import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { CONTENT_TYPES, GRADES, REQUEST_STATES, ROLES, VIDEO_LIMIT, VIDEO_TYPES, loginEmail, normalizeUsername } from './shared.js';

initializeApp();
const db = getFirestore();
const auth = getAuth();
const profiles = db.collection('profiles');
const groups = db.collection('groups');
const registrations = db.collection('registrations');
const gradeRef = grade => db.collection('grades').doc(String(grade));
const now = () => FieldValue.serverTimestamp();
const options = { region: 'us-central1', maxInstances: 10 };

function fail(message, code = 'invalid-argument') {
  throw new HttpsError(code, message);
}
function text(value, label, max, optional = false) {
  if (typeof value === 'string' && value.trim().length <= max && (optional || value.trim())) return value.trim();
  fail(`تحقق من حقل «${label}».`);
}
function choice(value, allowed, label) {
  if (allowed.includes(value)) return value;
  fail(`اختر قيمة صحيحة لحقل «${label}».`);
}
function id(value) {
  if (typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value)) return value;
  fail('معرّف السجل غير صالح.');
}
function operationId(value) {
  if (typeof value === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(value)) return value;
  fail('معرّف العملية غير صالح.');
}
function grade(value) { return choice(value, GRADES, 'الصف'); }
function password(value) {
  if (typeof value === 'string' && value.length >= 10 && value.length <= 120) return value;
  fail('يجب أن تتكون كلمة المرور من ١٠ إلى ١٢٠ رمزًا.');
}
function forbidden() { fail('ليست لديك صلاحية لتنفيذ هذه العملية.', 'permission-denied'); }

async function actor(request, roles, reader = db) {
  if (!request.auth) fail('سجّل الدخول للمتابعة.', 'unauthenticated');
  const ref = profiles.doc(request.auth.uid);
  const snapshot = reader === db ? await ref.get() : await reader.get(ref);
  const profile = snapshot.data();
  if (!profile || !roles.includes(profile.role) || request.auth.token.auth_time < (profile.sessionAfter ?? 0)) forbidden();
  return { ...profile, uid: snapshot.id };
}
async function record(tx, ref) {
  const snap = await tx.get(ref);
  if (!snap.exists) fail('السجل المطلوب غير موجود.', 'not-found');
  return snap.data();
}
function needRole(profile, role) {
  if (profile.role !== role) fail('لا يتطابق دور الحساب مع هذه العملية.', 'failed-precondition');
}

async function createAccount(request, data) {
  const admin = await actor(request, ['admin']);
  const uid = operationId(data.operationId);
  let username;
  try { username = normalizeUsername(data.username); } catch (error) { fail(error.message); }
  const email = await loginEmail(username);
  const name = text(data.name, 'الاسم', 100);
  const role = choice(data.role, ROLES, 'الدور');
  const studentGrade = role === 'student' ? grade(data.grade) : null;
  const secret = password(data.password);
  try {
    await auth.createUser({ uid, email, password: secret, displayName: name, disabled: true });
  } catch (error) {
    if (!['auth/email-already-exists', 'auth/uid-already-exists'].includes(error.code)) throw error;
    const existing = await auth.getUserByEmail(email).catch(() => null);
    if (existing?.uid !== uid || existing.displayName !== name) fail('اسم المستخدم مستخدم بالفعل.', 'already-exists');
  }
  const ref = profiles.doc(uid);
  await db.runTransaction(async tx => {
    await actor(request, ['admin'], tx);
    const snapshot = await tx.get(ref);
    if (snapshot.exists) {
      const original = snapshot.data();
      if (original.username !== username || original.createdBy !== admin.uid) forbidden();
      return;
    }
    tx.create(ref, { username, name, role, grade: studentGrade, groupId: null, createdBy: admin.uid, createdAt: now() });
  });
  await auth.updateUser(uid, { disabled: false });
  return { id: uid };
}

async function resetPassword(request, data) {
  await actor(request, ['admin']);
  const uid = id(data.uid);
  const secret = password(data.password);
  await db.runTransaction(async tx => {
    await actor(request, ['admin'], tx);
    await record(tx, profiles.doc(uid));
    tx.update(profiles.doc(uid), { sessionAfter: Math.floor(Date.now() / 1000) + 1 });
  });
  await auth.updateUser(uid, { password: secret });
  await auth.revokeRefreshTokens(uid);
  return {};
}

async function accountRole(tx, me, data) {
  const uid = id(data.uid);
  const ref = profiles.doc(uid);
  const current = await record(tx, ref);
  const role = choice(data.role, ROLES, 'الدور');
  const nextGrade = role === 'student' ? grade(data.grade) : null;
  if (role === current.role && nextGrade === current.grade) return;
  if (uid === me.uid) fail('لا يمكنك تغيير دور حسابك.', 'failed-precondition');
  if (current.groupId) fail('أزل الطالب من مجموعته أولًا.', 'failed-precondition');
  if (current.role === 'teacher' && !(await tx.get(groups.where('teacherId', '==', uid).limit(1))).empty) {
    fail('أعد إسناد مجموعات المعلم أولًا.', 'failed-precondition');
  }
  if (current.role === 'parent' && !(await tx.get(ref.collection('children').limit(1))).empty) {
    fail('أزل روابط ولي الأمر أولًا.', 'failed-precondition');
  }
  const guardians = await tx.get(ref.collection('guardians').limit(1));
  if (!guardians.empty) fail('أزل روابط أولياء الأمور لهذا الطالب أولًا.', 'failed-precondition');
  tx.update(ref, { role, grade: nextGrade, updatedAt: now() });
}

async function parentLink(tx, _me, data) {
  const parentId = id(data.parentId);
  const studentId = id(data.studentId);
  const parent = profiles.doc(parentId);
  const student = profiles.doc(studentId);
  const [p, s] = await Promise.all([record(tx, parent), record(tx, student)]);
  needRole(p, 'parent');
  needRole(s, 'student');
  const link = parent.collection('children').doc(studentId);
  const reciprocal = student.collection('guardians').doc(parentId);
  if (data.remove === true) {
    tx.delete(link);
    tx.delete(reciprocal);
    return;
  }
  tx.set(link, { name: s.name, grade: s.grade, linkedAt: now() });
  tx.set(reciprocal, { linkedAt: now() });
}

async function saveGroup(tx, _me, data) {
  const ref = groups.doc(data.id ? id(data.id) : operationId(data.operationId));
  const previous = (await tx.get(ref)).data();
  const name = text(data.name, 'اسم المجموعة', 100);
  const selectedGrade = grade(data.grade);
  const teacherId = data.teacherId ? id(data.teacherId) : null;
  if (teacherId) needRole(await record(tx, profiles.doc(teacherId)), 'teacher');
  if (previous && previous.grade !== selectedGrade) fail('صف المجموعة ثابت بعد إنشائها.');
  tx.set(ref, { name, grade: selectedGrade, teacherId, ...(!previous && { createdAt: now() }) }, { merge: true });
  return { id: ref.id };
}

async function registerRequest(tx, me, data) {
  const ref = registrations.doc(data.id ? id(data.id) : operationId(data.operationId));
  const previous = (await tx.get(ref)).data();
  if (data.id && !previous) fail('الطلب غير موجود.', 'not-found');
  if (!data.id && previous) return { id: ref.id };
  const name = text(data.name, 'اسم الطالب', 100);
  const contact = text(data.contact, 'وسيلة التواصل', 120);
  const notes = text(data.notes ?? '', 'الملاحظات', 1000, true);
  const selectedGrade = grade(data.grade);
  const status = choice(data.status, REQUEST_STATES, 'حالة الطلب');
  if (status === 'enrolled' && !previous?.studentId) fail('وزّع الطالب على مجموعة لتأكيد التحاقه.');
  if (previous?.studentId && (status !== 'enrolled' || selectedGrade !== previous.grade)) {
    fail('أزل الطالب من المجموعة قبل تغيير حالة طلب التحاقه أو صفّه.');
  }
  tx.set(ref, { name, contact, notes, grade: selectedGrade, status, updatedAt: now(), updatedBy: me.uid,
    ...(!previous && { createdAt: now(), studentId: null, groupId: null }) }, { merge: true });
  return { id: ref.id };
}

async function enroll(tx, _me, data) {
  const student = profiles.doc(id(data.studentId));
  const profile = await record(tx, student);
  needRole(profile, 'student');
  const group = data.groupId ? groups.doc(id(data.groupId)) : null;
  if (group && (await record(tx, group)).grade !== profile.grade) fail('اختر مجموعة من صف الطالب.');
  const requestRef = data.requestId ? registrations.doc(id(data.requestId)) : null;
  const nextRequestId = requestRef?.id ?? profile.registrationId ?? null;
  const linkedRequest = nextRequestId ? registrations.doc(nextRequestId) : null;
  const previous = linkedRequest ? await record(tx, linkedRequest) : null;
  if (requestRef && (!group || previous.grade !== profile.grade ||
      (previous.studentId && previous.studentId !== student.id) ||
      (profile.registrationId && profile.registrationId !== requestRef.id))) {
    fail('يتعذر ربط الطلب بهذا الطالب أو بهذه المجموعة.', 'failed-precondition');
  }
  tx.update(student, { groupId: group?.id ?? null, registrationId: group ? nextRequestId : null });
  if (profile.groupId && profile.groupId !== group?.id) {
    tx.delete(groups.doc(profile.groupId).collection('students').doc(student.id));
  }
  if (group) tx.set(group.collection('students').doc(student.id), { name: profile.name, grade: profile.grade, joinedAt: now() });
  if (linkedRequest) tx.update(linkedRequest, {
    studentId: group ? student.id : null, groupId: group?.id ?? null, status: group ? 'enrolled' : 'accepted', updatedAt: now()
  });
}

async function attendance(tx, me, data) {
  const groupId = id(data.groupId);
  const studentId = id(data.studentId);
  const group = await record(tx, groups.doc(groupId));
  if (group.teacherId !== me.uid) forbidden();
  const student = profiles.doc(studentId);
  const profile = await record(tx, student);
  if (profile.role !== 'student' || profile.groupId !== groupId) forbidden();
  const date = typeof data.date === 'string' ? data.date : '';
  const parsed = new Date(date);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(parsed.valueOf()) ||
      parsed.toISOString().slice(0, 10) !== date) fail('تاريخ الحصة غير صالح.');
  const slot = choice(data.slot, [1, 2, 3, 4], 'الحصة');
  const status = choice(data.status, ['present', 'absent'], 'الحضور');
  tx.set(student.collection('attendance').doc(`${groupId}_${date}_${slot}`),
    { groupId, groupName: group.name, date, slot, status, recordedAt: now() });
}

function parseQuestions(value) {
  if (!Array.isArray(value) || value.length < 1 || value.length > 30) fail('أضف من ١ إلى ٣٠ سؤالًا.');
  return value.map(item => {
    const prompt = text(item?.prompt, 'السؤال', 450);
    if (!Array.isArray(item.options) || item.options.length < 2 || item.options.length > 5) fail('أضف من خيارين إلى خمسة خيارات للسؤال.');
    const options = item.options.map(option => text(option, 'الخيار', 200));
    const answer = choice(item.answer, options.map((_, i) => i), 'الإجابة الصحيحة');
    const explanation = text(item.explanation ?? '', 'توضيح الحل', 1000, true);
    const model = choice(item.model ?? '', ['', 'cube'], 'المجسّم');
    return { prompt, options, answer, explanation, model };
  });
}
function httpsUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
  } catch {}
  fail('أدخل رابط فيديو مباشر يبدأ بـ HTTPS.');
}

async function createContent(tx, me, data) {
  const selectedGrade = grade(data.grade);
  const type = choice(data.type, CONTENT_TYPES, 'نوع المحتوى');
  const ref = gradeRef(selectedGrade).collection('content').doc(operationId(data.operationId));
  if ((await tx.get(ref)).exists) return { id: ref.id };
  const title = text(data.title, 'العنوان', 160);
  const unit = text(data.unit, 'الوحدة', 120);
  const description = text(data.description ?? '', 'الوصف', 1500, true);
  const externalUrl = type === 'video' && data.externalUrl ? httpsUrl(text(data.externalUrl, 'رابط الفيديو', 2000)) : null;
  const questions = type === 'video' ? [] : parseQuestions(data.questions);
  tx.create(ref, { title, unit, description, type, grade: selectedGrade, published: false, externalUrl,
    questions: questions.map(({ prompt, options, model }) => ({ prompt, options, model })), createdBy: me.uid, createdAt: now() });
  if (questions.length) tx.create(gradeRef(selectedGrade).collection('keys').doc(ref.id),
    { answers: questions.map(({ answer, explanation }) => ({ answer, explanation })) });
  return { id: ref.id };
}

async function publishContent(tx, _me, data) {
  const selectedGrade = grade(data.grade);
  const ref = gradeRef(selectedGrade).collection('content').doc(id(data.id));
  const content = await record(tx, ref);
  const published = choice(data.published, [true, false], 'حالة النشر');
  if (published && content.type === 'video' && !content.externalUrl) {
    const [metadata] = await getStorage().bucket().file(`recordings/${selectedGrade}/${ref.id}/video`).getMetadata()
      .catch(error => { if (Number(error.code) === 404) fail('ارفع ملف الفيديو أولًا.', 'failed-precondition'); throw error; });
    if (!VIDEO_TYPES.includes(metadata.contentType) || Number(metadata.size) > VIDEO_LIMIT) fail('الفيديو غير صالح للنشر.');
  }
  tx.update(ref, { published, updatedAt: now() });
}

async function submit(tx, me, data) {
  const contentId = id(data.id);
  const ref = gradeRef(grade(me.grade));
  const result = profiles.doc(me.uid).collection('attempts').doc(contentId);
  const old = (await tx.get(result)).data();
  if (old) return old;
  const content = await record(tx, ref.collection('content').doc(contentId));
  if (!content.published || content.type === 'video') forbidden();
  const key = await record(tx, ref.collection('keys').doc(contentId));
  if (!Array.isArray(data.answers) || data.answers.length !== key.answers.length) fail('أجب عن جميع الأسئلة.');
  const review = key.answers.map(({ answer, explanation }, i) => {
    const selected = choice(data.answers[i], content.questions[i].options.map((_, j) => j), 'الإجابة');
    return { prompt: content.questions[i].prompt, selected: content.questions[i].options[selected],
      correct: content.questions[i].options[answer], success: selected === answer, explanation };
  });
  const score = review.filter(item => item.success).length;
  const summary = { title: content.title, type: content.type, grade: me.grade, score, total: review.length };
  tx.create(result, { ...summary, completedAt: now() });
  tx.create(profiles.doc(me.uid).collection('reviews').doc(contentId), { review });
  return { ...summary, review };
}

export const progress = onCall(options, async request => {
  const me = await actor(request, ['student', 'parent', 'teacher', 'admin']);
  const uid = id(request.data?.studentId);
  return db.runTransaction(async tx => {
    await actor(request, [me.role], tx);
    if (me.role === 'student' && me.uid !== uid) forbidden();
    if (me.role === 'parent' && !(await tx.get(profiles.doc(me.uid).collection('children').doc(uid))).exists) forbidden();
    const profile = (await tx.get(profiles.doc(uid))).data();
    if (profile?.role !== 'student') forbidden();
    if (me.role === 'teacher' && (!profile.groupId ||
        (await tx.get(groups.doc(profile.groupId))).data()?.teacherId !== me.uid)) forbidden();
    const source = gradeRef(grade(profile.grade)).collection('content');
    const results = profiles.doc(uid).collection('attempts');
    const counts = {};
    for (const type of ['exercise', 'exam']) {
      const query = source.where('type', '==', type).where('published', '==', true);
      const total = (await tx.get(query.count())).data().count;
      let completed = 0;
      let page = await tx.get(query.select().limit(100));
      while (!page.empty) {
        const attempts = await tx.getAll(...page.docs.map(doc => results.doc(doc.id)));
        completed += attempts.filter(snap => snap.exists).length;
        if (page.size < 100) break;
        page = await tx.get(query.select().startAfter(page.docs.at(-1)).limit(100));
      }
      counts[type] = { total, completed, remaining: total - completed };
    }
    return counts;
  }, { readOnly: true });
});

const actions = {
  accountRole: [['admin'], accountRole], parentLink: [['admin'], parentLink], saveGroup: [['admin'], saveGroup],
  registration: [['admin', 'registrar'], registerRequest], enroll: [['admin', 'registrar'], enroll],
  attendance: [['teacher'], attendance], createContent: [['admin'], createContent], publishContent: [['admin'], publishContent],
  submit: [['student'], submit],
};
export const mutate = onCall(options, async request => {
  const data = request.data ?? {};
  if (data.action === 'createAccount') return createAccount(request, data);
  if (data.action === 'resetPassword') return resetPassword(request, data);
  if (!Object.hasOwn(actions, data.action)) fail('عملية غير معروفة.');
  const [roles, run] = actions[data.action];
  return db.runTransaction(async tx => (await run(tx, await actor(request, roles, tx), data)) ?? {});
});

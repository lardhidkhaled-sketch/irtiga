import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, test } from 'node:test';
import { createRequire } from 'node:module';
import { deleteApp, initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, signInWithEmailAndPassword } from 'firebase/auth';
import { collection, connectFirestoreEmulator, doc, getCountFromServer, getDocFromServer, getDocsFromServer,
  getFirestore, orderBy, query, setDoc, updateDoc, where } from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions';
import { connectStorageEmulator, getBytes, getStorage, ref, uploadBytes } from 'firebase/storage';
import { loginEmail } from '../functions/shared.js';

const requireAdmin = createRequire(new URL('../functions/package.json', import.meta.url));
const { initializeApp: adminApp } = requireAdmin('firebase-admin/app');
const { getAuth: adminAuth } = requireAdmin('firebase-admin/auth');
const { getFirestore: adminFirestore } = requireAdmin('firebase-admin/firestore');

const projectId = 'demo-irtiqaa';
const config = { projectId, apiKey: 'demo-api-key', storageBucket: `${projectId}.appspot.com` };
const password = randomUUID();
const suffix = randomUUID().slice(0, 8);
const apps = [];
const denied = error => /permission-denied|unauthorized/.test(error.code);

function client(name) {
  const app = initializeApp(config, name);
  apps.push(app);
  const auth = getAuth(app);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  const db = getFirestore(app);
  connectFirestoreEmulator(db, '127.0.0.1', 8089);
  const fn = getFunctions(app);
  connectFunctionsEmulator(fn, '127.0.0.1', 5001);
  const storage = getStorage(app);
  connectStorageEmulator(storage, '127.0.0.1', 9199);
  return { auth, db, storage,
    call: async (action, data = {}) => (await httpsCallable(fn, 'mutate')({ ...data, action })).data,
    progress: async studentId => (await httpsCallable(fn, 'progress')({ studentId })).data };
}
async function signIn(username, expectedRole) {
  const app = client(username);
  const { user } = await signInWithEmailAndPassword(app.auth, await loginEmail(username.toUpperCase()), password);
  const profile = await getDocFromServer(doc(app.db, 'profiles', user.uid));
  assert.equal(profile.data().role, expectedRole);
  return { ...app, id: user.uid };
}
after(async () => { await Promise.all(apps.map(app => deleteApp(app))); });

test('Firebase flows and access rules', async t => {
  const sdk = adminApp({ projectId });
  const master = `admin-${suffix}`;
  const { uid } = await adminAuth(sdk).createUser({ email: await loginEmail(master), password });
  await adminFirestore(sdk).doc(`profiles/${uid}`).set({
    name: 'مدير الاختبار', username: master, role: 'admin', grade: null, groupId: null, createdAt: new Date()
  });
  let admin, registrar, teacher, parent, student, stranger, group, otherGroup, exercise, exam, video;
  const make = async (name, role, grade = null) => {
    const username = `${name}-${suffix}`;
    const input = { name, username, role, grade, password, operationId: randomUUID() };
    const result = await admin.call('createAccount', input);
    const repeat = await admin.call('createAccount', input);
    assert.equal(result.id, repeat.id);
    return signIn(username, role);
  };

  await t.test('sign in with each of the five roles', async () => {
    admin = await signIn(master, 'admin');
    registrar = await make('registrar', 'registrar');
    teacher = await make('teacher', 'teacher');
    parent = await make('parent', 'parent');
    student = await make('student', 'student', 6);
    stranger = await make('stranger', 'student', 7);
    await assert.rejects(admin.call('createAccount', {
      name: 'مكرر', username: master, role: 'teacher', password, operationId: randomUUID()
    }), { code: 'functions/already-exists' });
  });
  await t.test('only admin manages accounts, staff cannot write roles directly', async () => {
    for (const account of [registrar, teacher, parent, student]) {
      await assert.rejects(account.call('createAccount', { username: `blocked-${suffix}` }), denied);
      await assert.rejects(account.call('accountRole', { uid: account.id, role: 'admin' }), denied);
      await assert.rejects(account.call('resetPassword', { uid: student.id, password }), denied);
      await assert.rejects(updateDoc(doc(account.db, 'profiles', account.id), { role: 'admin' }), denied);
      await assert.rejects(account.call('parentLink', { parentId: parent.id, studentId: student.id }), denied);
      await assert.rejects(account.call('publishContent', { grade: 6, id: randomUUID(), published: true }), denied);
    }
    const guest = client('guest');
    await assert.rejects(guest.call('createAccount'), { code: 'functions/unauthenticated' });
  });
  await t.test('registration, group assignment and teacher isolation', async () => {
    group = (await admin.call('saveGroup', { operationId: randomUUID(), name: 'مجموعة السادس', teacherId: teacher.id, grade: 6 })).id;
    otherGroup = (await admin.call('saveGroup', { operationId: randomUUID(), name: 'مجموعة السابع', grade: 7 })).id;
    const request = await registrar.call('registration', {
      operationId: randomUUID(), name: 'طالب الاختبار', contact: 'متابعة داخلية', grade: 6, status: 'review'
    });
    await registrar.call('enroll', { groupId: group, studentId: student.id, requestId: request.id });
    await registrar.call('enroll', { groupId: otherGroup, studentId: stranger.id });
    assert.equal((await getDocFromServer(doc(registrar.db, 'registrations', request.id))).data().status, 'enrolled');
    await assert.rejects(registrar.call('saveGroup', { name: 'محاولة' }), denied);
    assert.equal((await getDocFromServer(doc(teacher.db, 'groups', group))).data().teacherId, teacher.id);
    await assert.rejects(getDocFromServer(doc(teacher.db, 'groups', otherGroup)), denied);
    await assert.rejects(getDocsFromServer(collection(teacher.db, 'groups')), denied);
    const assigned = query(collection(teacher.db, 'groups'), where('teacherId', '==', teacher.id), orderBy('createdAt', 'desc'));
    assert.equal((await getDocsFromServer(assigned)).size, 1);
    const roster = query(collection(teacher.db, `groups/${group}/students`), orderBy('joinedAt', 'desc'));
    assert.equal((await getCountFromServer(roster)).data().count, 1);
    const payload = { groupId: group, studentId: student.id, date: '2026-12-06', slot: 1, status: 'absent' };
    await teacher.call('attendance', payload);
    await teacher.call('attendance', { ...payload, status: 'present' });
    const sessions = query(collection(teacher.db, `profiles/${student.id}/attendance`), where('groupId', '==', group), orderBy('date', 'desc'));
    assert.equal((await getCountFromServer(sessions)).data().count, 1);
    assert.equal((await getDocsFromServer(sessions)).docs[0].data().status, 'present');
    await assert.rejects(teacher.call('attendance', { ...payload, groupId: otherGroup, studentId: stranger.id }), denied);
    await assert.rejects(getDocFromServer(doc(teacher.db, 'profiles', stranger.id)), denied);
    await assert.rejects(teacher.progress(stranger.id), denied);
  });
  await t.test('grading is server-side, retries do not duplicate attempts', async () => {
    for (const type of ['exercise', 'exam']) {
      const item = await admin.call('createContent', {
        operationId: randomUUID(), grade: 6, type, title: type, unit: 'وحدة الاختبار',
        questions: [{ prompt: 'كم وجهًا للمكعب؟', options: ['ستة', 'أربعة'], answer: 0, explanation: 'للمكعب ستة أوجه مربعة.', model: 'cube' }]
      });
      if (type === 'exercise') exercise = item.id;
      else exam = item.id;
      await assert.rejects(getDocFromServer(doc(student.db, 'grades', '6', 'content', item.id)), denied);
      await admin.call('publishContent', { id: item.id, grade: 6, published: true });
    }
    const curriculum = query(collection(student.db, 'grades/6/content'), where('published', '==', true),
      where('grade', '==', 6), orderBy('createdAt', 'desc'));
    assert.equal((await getDocsFromServer(curriculum)).size, 2);
    const content = await getDocFromServer(doc(student.db, 'grades/6/content', exercise));
    assert.equal(content.data().questions[0].answer, undefined);
    await assert.rejects(getDocFromServer(doc(student.db, 'grades/6/keys', exercise)), denied);
    await assert.rejects(getDocFromServer(doc(stranger.db, 'grades/6/content', exercise)), denied);
    await assert.rejects(stranger.call('submit', { id: exercise, answers: [0] }), { code: 'functions/not-found' });
    await assert.rejects(setDoc(doc(student.db, `profiles/${student.id}/attempts/${exercise}`), { score: 5 }), denied);
    const results = await Promise.all([student.call('submit', { id: exercise, answers: [0] }), student.call('submit', { id: exercise, answers: [0] })]);
    assert.deepEqual(results.map(row => row.score), [1, 1]);
    assert.equal((await getDocsFromServer(collection(student.db, `profiles/${student.id}/attempts`))).size, 1);
    assert.ok(exam);
  });
  await t.test('parents read linked follow-up only and unlinking immediately revokes access', async () => {
    const attendance = person => doc(parent.db, `profiles/${person}/attendance/${group}_2026-12-06_1`);
    const result = person => doc(parent.db, `profiles/${person}/attempts/${exercise}`);
    await assert.rejects(getDocFromServer(attendance(student.id)), denied);
    await admin.call('parentLink', { parentId: parent.id, studentId: student.id });
    assert.equal((await getDocFromServer(attendance(student.id))).data().status, 'present');
    assert.equal((await getDocFromServer(result(student.id))).data().score, 1);
    assert.deepEqual(await parent.progress(student.id), {
      exercise: { total: 1, completed: 1, remaining: 0 }, exam: { total: 1, completed: 0, remaining: 1 }
    });
    await assert.rejects(getDocFromServer(attendance(stranger.id)), denied);
    await assert.rejects(getDocFromServer(result(stranger.id)), denied);
    await assert.rejects(parent.progress(stranger.id), denied);
    await assert.rejects(getDocFromServer(doc(parent.db, `profiles/${student.id}/reviews/${exercise}`)), denied);
    await assert.rejects(getDocFromServer(doc(parent.db, 'grades/6/content', exercise)), denied);
    await assert.rejects(updateDoc(attendance(student.id), { status: 'absent' }), denied);
    await admin.call('parentLink', { parentId: parent.id, studentId: student.id, remove: true });
    await assert.rejects(getDocFromServer(attendance(student.id)), denied);
  });
  await t.test('private video upload and grade-limited playback', async () => {
    video = (await admin.call('createContent', { operationId: randomUUID(), grade: 6, type: 'video', title: 'شرح', unit: 'وحدة' })).id;
    const path = `recordings/6/${video}/video`;
    const payload = new Uint8Array([0, 0, 0, 0]);
    const mime = { contentType: 'video/mp4' };
    await assert.rejects(uploadBytes(ref(teacher.storage, path), payload, mime), denied);
    await assert.rejects(admin.call('publishContent', { grade: 6, id: video, published: true }), { code: 'functions/failed-precondition' });
    await uploadBytes(ref(admin.storage, path), payload, mime);
    await assert.rejects(getBytes(ref(student.storage, path)), denied);
    await admin.call('publishContent', { grade: 6, id: video, published: true });
    assert.equal((await getBytes(ref(student.storage, path))).byteLength, 4);
    await assert.rejects(getBytes(ref(stranger.storage, path)), denied);
    await assert.rejects(getBytes(ref(parent.storage, path)), denied);
    await assert.rejects(uploadBytes(ref(admin.storage, path), payload, mime), denied);
  });
});

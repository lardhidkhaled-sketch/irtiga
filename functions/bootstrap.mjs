import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { loginEmail, normalizeUsername } from './shared.js';

const projectId = process.env.GOOGLE_CLOUD_PROJECT;
if (!projectId) throw new Error('عيّن GOOGLE_CLOUD_PROJECT في بيئة الخادم.');
const authEmulator = Boolean(process.env.FIREBASE_AUTH_EMULATOR_HOST);
const firestoreEmulator = Boolean(process.env.FIRESTORE_EMULATOR_HOST);
if (authEmulator !== firestoreEmulator || (projectId.startsWith('demo-') && !authEmulator)) {
  throw new Error('استخدم محاكي Authentication ومحاكي Firestore معًا.');
}
if (!process.stdin.isTTY) throw new Error('شغّل الأمر من طرفية تفاعلية لإخفاء كلمة المرور.');

initializeApp({ projectId, ...(!authEmulator && { credential: applicationDefault() }) });
let hidden = false;
const output = new Writable({ write(chunk, _encoding, done) {
  if (!hidden) process.stdout.write(chunk);
  done();
} });
const reader = createInterface({ input: process.stdin, output, terminal: true });
try {
  const name = (await reader.question('اسم المدير: ')).trim();
  if (!name || name.length > 100) throw new Error('تحقق من الاسم.');
  const username = normalizeUsername(await reader.question('اسم المستخدم: '));
  process.stdout.write('كلمة المرور (مخفية): ');
  hidden = true;
  const password = await reader.question('');
  hidden = false;
  process.stdout.write('\n');
  if (password.length < 10 || password.length > 120) throw new Error('طول كلمة المرور من ١٠ إلى ١٢٠ رمزًا.');
  const email = await loginEmail(username);
  const uid = `bootstrap-${email.split('@')[0]}`;
  const db = getFirestore();
  const auth = getAuth();
  const marker = db.doc('system/bootstrap');
  const profile = db.doc(`profiles/${uid}`);
  const alreadyFinished = await db.runTransaction(async tx => {
    const previous = (await tx.get(marker)).data();
    if (previous && previous.uid !== uid) throw new Error('سبق حجز إنشاء الإدارة الأولى باسم مستخدم آخر.');
    if (previous?.complete) return true;
    if (!previous) tx.create(marker, { uid, complete: false });
    return false;
  });
  if (alreadyFinished) throw new Error('سبق إنشاء الإدارة الأولى لهذا المشروع.');
  try {
    await auth.createUser({ uid, email, password, displayName: name, disabled: true });
  } catch (error) {
    if (!['auth/uid-already-exists', 'auth/email-already-exists'].includes(error.code)) throw error;
    const existing = await auth.getUserByEmail(email);
    if (existing.uid !== uid) throw new Error('اسم المستخدم موجود مسبقًا.');
    await auth.updateUser(uid, { password, displayName: name });
  }
  await profile.set({ username, name, role: 'admin', grade: null, groupId: null, createdAt: FieldValue.serverTimestamp() });
  await auth.updateUser(uid, { disabled: false });
  await marker.update({ complete: true });
  console.log('تم إنشاء حساب الإدارة الأولى.');
} finally {
  reader.close();
}

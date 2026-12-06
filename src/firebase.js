import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import {
  collection, connectFirestoreEmulator, doc, getCountFromServer, getDocFromServer, getDocsFromServer,
  getFirestore, limit, onSnapshot, orderBy, query, startAfter, where
} from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions';
import { connectStorageEmulator, getBlob, getStorage, ref, uploadBytes } from 'firebase/storage';
import { loginEmail, VIDEO_LIMIT, VIDEO_TYPES } from '../functions/shared.js';

const env = import.meta.env;
const config = {
  apiKey: env.VITE_FIREBASE_API_KEY, authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID, storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  appId: env.VITE_FIREBASE_APP_ID
};
export const configured = Object.values(config).every(Boolean);
const app = configured ? initializeApp(config) : null;
const auth = app && getAuth(app);
const db = app && getFirestore(app);
const functions = app && getFunctions(app, 'us-central1');
const storage = app && getStorage(app);

if (app && env.VITE_FIREBASE_EMULATORS === 'true') {
  if (!config.projectId.startsWith('demo-')) throw new Error('Use a demo Firebase project with emulators.');
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8089);
  connectFunctionsEmulator(functions, '127.0.0.1', 5001);
  connectStorageEmulator(storage, '127.0.0.1', 9199);
}

export async function login(username, password) {
  if (!auth) throw new Error('تعذّر الاتصال. إعدادات Firebase غير مكتملة.');
  return signInWithEmailAndPassword(auth, await loginEmail(username), password);
}
export const logout = () => auth ? signOut(auth) : Promise.resolve();
export function watchSession(update) {
  if (!auth) {
    update({ user: null, profile: null });
    return () => {};
  }
  let unsubscribeProfile;
  const unsubscribeAuth = onAuthStateChanged(auth, user => {
    unsubscribeProfile?.();
    if (!user) {
      update({ user: null, profile: null });
      return;
    }
    update({ loading: true });
    unsubscribeProfile = onSnapshot(doc(db, 'profiles', user.uid), async snapshot => {
      const sessionAfter = snapshot.data()?.sessionAfter ?? 0;
      try {
        const token = await user.getIdTokenResult();
        if (auth.currentUser !== user) return;
        if (Date.parse(token.authTime) / 1000 < sessionAfter) {
          await signOut(auth);
          return;
        }
        update({ user, profile: snapshot.exists() ? { ...snapshot.data(), id: user.uid } : null });
      } catch (error) {
        if (auth.currentUser === user) update({ user, error });
      }
    }, error => update({ user, error }));
  }, error => update({ error }));
  return () => { unsubscribeAuth(); unsubscribeProfile?.(); };
}

export const PAGE_SIZE = 12;
export async function fetchPage({ path, filters = [], order = 'createdAt' }, cursor) {
  const base = query(collection(db, path), ...filters.map(([key, value]) => where(key, '==', value)));
  const page = query(base, orderBy(order, 'desc'), ...(cursor ? [startAfter(cursor)] : []), limit(PAGE_SIZE));
  const [docs, count] = await Promise.all([getDocsFromServer(page), cursor ? null : getCountFromServer(base)]);
  return { rows: docs.docs.map(row => ({ ...row.data(), id: row.id })),
    next: docs.size === PAGE_SIZE ? docs.docs.at(-1) : null, total: count?.data().count };
}
export async function fetchOne(path) {
  const snapshot = await getDocFromServer(doc(db, path));
  if (!snapshot.exists()) throw new Error('لم يتم العثور على السجل.');
  return { ...snapshot.data(), id: snapshot.id };
}
export const mutate = async (action, data) => (await httpsCallable(functions, 'mutate')({ action, ...data })).data;
export const progress = async studentId => (await httpsCallable(functions, 'progress')({ studentId })).data;
const recording = (grade, id) => ref(storage, `recordings/${grade}/${id}/video`);
export async function uploadVideo(grade, id, file) {
  if (!VIDEO_TYPES.includes(file.type) || !file.size || file.size > VIDEO_LIMIT) {
    throw new Error('اختر ملف MP4 أو WebM لا يتجاوز ٣٠ ميغابايت.');
  }
  await uploadBytes(recording(grade, id), file, { contentType: file.type });
}
export const readVideo = (grade, id) => getBlob(recording(grade, id), VIDEO_LIMIT);

export function errorText(error) {
  const messages = {
    'auth/invalid-credential': 'اسم المستخدم أو كلمة المرور غير صحيحة.',
    'auth/user-disabled': 'الحساب غير متاح حاليًا. تواصل مع الإدارة.',
    'auth/too-many-requests': 'محاولات كثيرة. انتظر قليلًا ثم أعد المحاولة.',
    'auth/network-request-failed': 'تعذّر الاتصال. أعد المحاولة عند عودة الشبكة.',
    'permission-denied': 'ليست لديك صلاحية لقراءة هذه البيانات.',
    'storage/unauthorized': 'ليست لديك صلاحية للوصول إلى التسجيل.',
    'storage/object-not-found': 'ملف التسجيل غير موجود.',
    'functions/internal': 'تعذّر إتمام العملية. أعد المحاولة.',
    unavailable: 'الخدمة غير متاحة حاليًا. أعد المحاولة.'
  };
  if (messages[error?.code]) return messages[error.code];
  if (error?.code?.startsWith('functions/') || !error?.code) return error?.message || 'تعذّر إتمام العملية.';
  return 'تعذّر تحميل البيانات. أعد المحاولة.';
}

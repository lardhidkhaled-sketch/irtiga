export const ROLES = ['admin', 'registrar', 'teacher', 'parent', 'student'];
export const GRADES = [6, 7, 8, 9];
export const CONTENT_TYPES = ['video', 'exercise', 'exam'];
export const REQUEST_STATES = ['new', 'review', 'accepted', 'enrolled', 'closed'];
export const VIDEO_TYPES = ['video/mp4', 'video/webm'];
export const VIDEO_LIMIT = 30 * 1024 * 1024;

export function normalizeUsername(value) {
  const name = typeof value === 'string' ? value.trim().normalize('NFKC').toLowerCase() : '';
  if (!/^[\p{L}\p{N}][\p{L}\p{N}\p{M}_.-]{2,23}$/u.test(name)) {
    throw new Error('استخدم اسم مستخدم من ٣ إلى ٢٤ حرفًا أو رقمًا. يمكن أيضًا استخدام النقطة والشرطة والشرطة السفلية.');
  }
  return name;
}

export async function loginEmail(username) {
  const bytes = new TextEncoder().encode(normalizeUsername(username));
  const hash = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes));
  const name = Array.from(hash.slice(0, 24), byte => byte.toString(16).padStart(2, '0')).join('');
  return `${name}@login.irtiqaa.invalid`;
}

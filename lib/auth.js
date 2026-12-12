import { SignJWT, jwtVerify } from 'jose';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { db } from './db';
import { User } from './models';
import { ser } from './utils';

const COOKIE = 'narration_session';
const secret = () => new TextEncoder().encode(process.env.AUTH_SECRET || 'narration-dev-secret-change-me-in-env');

export const signToken = (userId, exp = '7d') => new SignJWT({ uid: String(userId) }).setProtectedHeader({ alg: 'HS256' }).setExpirationTime(exp).sign(secret());

export async function createSession(userId) {
  const token = await signToken(userId);
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 60 * 60 * 24 * 7 });
}

export async function destroySession() {
  (await cookies()).delete(COOKIE);
}

export async function getUser() {
  let token = (await cookies()).get(COOKIE)?.value;
  if (!token) {
    // The Android app sends its token as "Authorization: Bearer <token>"
    const h = (await headers()).get('authorization');
    if (h?.startsWith('Bearer ')) token = h.slice(7);
  }
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    await db();
    const u = await User.findById(payload.uid).select('-passwordHash').lean();
    return u && u.active ? ser(u) : null;
  } catch {
    return null;
  }
}

export async function requireUser(roles) {
  const u = await getUser();
  if (!u) redirect('/login');
  if (roles && !roles.includes(u.role)) redirect('/dashboard');
  return u;
}

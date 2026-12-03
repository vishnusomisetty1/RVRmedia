import 'server-only';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

import { hmac, safeEqual } from './access';
import { findUser, type StudioUser } from './accounts';
import { studioReady } from './setup';

/**
 * Sessions for /studio.
 *
 * The cookie holds `username.expiry.version.signature`. The signature is an
 * HMAC over the rest, and `version` changes whenever that account's password
 * does. Every request re-loads the account, so changing a password,
 * removing a photographer, or demoting them takes effect at once, with no
 * session store to keep in sync.
 */

const COOKIE = 'rvr_studio';
const SESSION_DAYS = 14;

function sign(username: string, expires: number, version: string): string {
  return hmac(`studio|${username}|${expires}|${version}`);
}

export async function startSession(user: StudioUser): Promise<void> {
  const expires = Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000;
  const value = [
    user.username,
    expires,
    user.version,
    sign(user.username, expires, user.version),
  ].join('.');

  (await cookies()).set(COOKIE, value, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    expires: new Date(expires),
  });
}

export async function endSession(): Promise<void> {
  (await cookies()).set(COOKIE, '', { path: '/', maxAge: 0 });
}

/** The signed-in photographer, or null. */
export async function getStudioUser(): Promise<StudioUser | null> {
  // With settings missing, nobody counts as signed in: the sign-in page
  // explains what to set, rather than storage or signing crashing later.
  if (!studioReady()) return null;

  const value = (await cookies()).get(COOKIE)?.value;
  if (!value) return null;

  // Usernames may contain dots, so read the three fixed fields off the end.
  const parts = value.split('.');
  if (parts.length < 4) return null;
  const signature = parts.pop()!;
  const version = parts.pop()!;
  const expires = Number(parts.pop());
  const username = parts.join('.');

  if (!Number.isFinite(expires) || expires < Date.now()) return null;
  if (!safeEqual(signature, sign(username, expires, version))) return null;

  const user = await findUser(username);
  if (!user || !safeEqual(user.version, version)) return null;
  return user;
}

/** For pages: sends signed-out visitors to the sign-in screen. */
export async function requireStudioUser(next = '/studio'): Promise<StudioUser> {
  const user = await getStudioUser();
  if (!user) {
    redirect(`/studio/login?next=${encodeURIComponent(next)}`);
  }
  return user;
}

/** For server actions and routes: throws unless signed in. */
export async function assertAdmin(): Promise<StudioUser> {
  const user = await getStudioUser();
  if (!user) throw new Error('Not signed in.');
  return user;
}

export async function assertOwner(): Promise<StudioUser> {
  const user = await assertAdmin();
  if (user.role !== 'owner') throw new Error('Only owners can do that.');
  return user;
}

/** Only same-site /studio paths, so ?next= can't bounce people off-site. */
export function safeNext(value: unknown): string {
  const next = typeof value === 'string' ? value : '';
  return /^\/studio(\/[A-Za-z0-9/_.-]*)?$/.test(next) && !next.includes('//')
    ? next
    : '/studio';
}

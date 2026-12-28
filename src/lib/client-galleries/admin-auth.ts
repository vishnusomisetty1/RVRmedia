import 'server-only';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

import { hmac, safeEqual } from './access';
import { studioReady } from './setup';

/**
 * Photographer sign-in for /studio: one shared admin key.
 *
 * The key is the ADMIN_KEY site setting (ADMIN_PASSWORD also works, for
 * the value already set before this existed). Entering it sets a signed,
 * httpOnly cookie holding `expiry.version.signature`, where `version` is
 * derived from the key itself. Changing the key in the site settings
 * therefore signs every device out at once.
 */

const COOKIE = 'rvr_studio';
const SESSION_DAYS = 14;

export type StudioUser = { name: string };

const ADMIN: StudioUser = { name: 'Admin' };

export function adminKey(): string | null {
  return process.env.ADMIN_KEY || process.env.ADMIN_PASSWORD || null;
}

function keyVersion(key: string): string {
  return hmac(`studio-key|${key}`).slice(0, 16);
}

function sign(expires: number, version: string): string {
  return hmac(`studio|${expires}|${version}`);
}

/** True when the entered key matches the site's admin key. */
export function checkAdminKey(input: string): boolean {
  const key = adminKey();
  return Boolean(key) && safeEqual(input, key!);
}

export async function startSession(): Promise<void> {
  const key = adminKey();
  if (!key) throw new Error('No admin key is set.');

  const expires = Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000;
  const version = keyVersion(key);

  (await cookies()).set(COOKIE, `${expires}.${version}.${sign(expires, version)}`, {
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

/** The signed-in admin, or null. */
export async function getStudioUser(): Promise<StudioUser | null> {
  // With settings missing, nobody counts as signed in: the sign-in page
  // explains what to set, rather than storage or signing crashing later.
  if (!studioReady()) return null;

  const key = adminKey();
  const value = (await cookies()).get(COOKIE)?.value;
  if (!key || !value) return null;

  const [rawExpires, version, signature] = value.split('.');
  const expires = Number(rawExpires);
  if (!version || !signature) return null;
  if (!Number.isFinite(expires) || expires < Date.now()) return null;
  if (!safeEqual(version, keyVersion(key))) return null;
  if (!safeEqual(signature, sign(expires, version))) return null;

  return ADMIN;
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

/** Only same-site /studio paths, so ?next= can't bounce people off-site. */
export function safeNext(value: unknown): string {
  const next = typeof value === 'string' ? value : '';
  return /^\/studio(\/[A-Za-z0-9/_.-]*)?$/.test(next) && !next.includes('//')
    ? next
    : '/studio';
}

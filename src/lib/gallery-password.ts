import 'server-only';

import {
  createHmac,
  randomBytes,
  scrypt,
  timingSafeEqual,
} from 'node:crypto';
import { promisify } from 'node:util';

import type { GalleryMeta } from './r2';

const derive = promisify<string, Buffer, number, Buffer>(scrypt);
const KEY_LENGTH = 32;

/** Returns "salt:key", so the password itself is never stored. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt, KEY_LENGTH);
  return `${salt.toString('hex')}:${key.toString('hex')}`;
}

export async function checkPassword(
  password: string,
  hash: string,
): Promise<boolean> {
  const [salt, key] = hash.split(':').map((part) => Buffer.from(part, 'hex'));
  return timingSafeEqual(await derive(password, salt, KEY_LENGTH), key);
}

export function unlockCookieName(token: string): string {
  return `gallery_${token}`;
}

/**
 * Proof that a visitor knew the password. Keyed by the stored hash, which never
 * leaves the server, so changing the password locks everyone out again.
 */
export function unlockCookieValue(token: string, hash: string): string {
  return createHmac('sha256', hash).update(token).digest('base64url');
}

export function isUnlocked(
  meta: GalleryMeta,
  cookies: { get(name: string): { value: string } | undefined },
): boolean {
  if (!meta.passwordHash) {
    return true;
  }

  const given = Buffer.from(cookies.get(unlockCookieName(meta.token))?.value ?? '');
  const expected = Buffer.from(unlockCookieValue(meta.token, meta.passwordHash));
  return given.length === expected.length && timingSafeEqual(given, expected);
}

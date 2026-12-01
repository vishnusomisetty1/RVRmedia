import 'server-only';

import {
  createHmac,
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
} from 'node:crypto';
import { promisify } from 'node:util';
import { cookies } from 'next/headers';

import type { ClientGallery } from './types';

const scrypt = promisify(scryptCallback) as (
  password: string,
  salt: Buffer,
  keylen: number,
) => Promise<Buffer>;

const KEY_LENGTH = 32;
/** How long a client stays unlocked after entering the password. */
const ACCESS_DAYS = 30;

export async function hashPassword(
  password: string,
): Promise<{ passwordHash: string; passwordSalt: string }> {
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, KEY_LENGTH);
  return {
    passwordHash: hash.toString('base64url'),
    passwordSalt: salt.toString('base64url'),
  };
}

export async function verifyHash(
  password: string,
  passwordHash: string,
  passwordSalt: string,
): Promise<boolean> {
  const expected = Buffer.from(passwordHash, 'base64url');
  const actual = await scrypt(
    password,
    Buffer.from(passwordSalt, 'base64url'),
    KEY_LENGTH,
  );
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export function checkPassword(
  gallery: ClientGallery,
  password: string,
): Promise<boolean> {
  return verifyHash(password, gallery.passwordHash, gallery.passwordSalt);
}

/** HMAC with the app secret, for signed cookies. */
export function hmac(data: string): string {
  return createHmac('sha256', secret()).update(data).digest('base64url');
}

export function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/** A readable password the photographer can text to a client. */
export function suggestPassword(): string {
  // No 0/O/1/l/I, so it survives being read aloud or retyped.
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = randomBytes(8);
  let out = '';
  for (let i = 0; i < 8; i += 1) {
    out += alphabet[bytes[i] % alphabet.length];
    if (i === 3) out += '-';
  }
  return out;
}

// --- Access cookie --------------------------------------------------------
//
// After the right password, the client gets an httpOnly cookie scoped to that
// one gallery's path. Its value is an expiry plus an HMAC over the gallery id,
// the expiry and the current password hash. So resetting the password locks
// out everyone who unlocked with the old one.

export function cookieName(id: string): string {
  return `rvr_gallery_${id}`;
}

function secret(): string {
  const value = process.env.GALLERY_SECRET ?? process.env.R2_SECRET_ACCESS_KEY;
  if (value) return value;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Set GALLERY_SECRET to sign client gallery access.');
  }
  return 'rvr-local-dev-only';
}

function sign(gallery: ClientGallery, expires: number): string {
  return createHmac('sha256', secret())
    .update(`${gallery.id}|${expires}|${gallery.passwordHash}`)
    .digest('base64url');
}

export async function grantAccess(gallery: ClientGallery): Promise<void> {
  const expires = Date.now() + ACCESS_DAYS * 24 * 60 * 60 * 1000;
  const store = await cookies();
  store.set(cookieName(gallery.id), `${expires}.${sign(gallery, expires)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: `/galleries/${gallery.id}`,
    expires: new Date(expires),
  });
}

export async function revokeAccess(id: string): Promise<void> {
  const store = await cookies();
  store.set(cookieName(id), '', { path: `/galleries/${id}`, maxAge: 0 });
}

export async function hasAccess(gallery: ClientGallery): Promise<boolean> {
  const store = await cookies();
  const value = store.get(cookieName(gallery.id))?.value;
  if (!value) return false;

  const dot = value.indexOf('.');
  if (dot === -1) return false;

  const expires = Number(value.slice(0, dot));
  if (!Number.isFinite(expires) || expires < Date.now()) return false;

  const expected = Buffer.from(sign(gallery, expires));
  const given = Buffer.from(value.slice(dot + 1));
  return expected.length === given.length && timingSafeEqual(expected, given);
}

import 'server-only';

import { hashPassword, hmac, safeEqual, verifyHash } from './access';
import { getText, putText } from './storage';

/**
 * Photographer accounts for /studio.
 *
 * Two kinds:
 * - The **owner login** from the ADMIN_USER / ADMIN_PASSWORD env vars (the
 *   same pair the older /admin guard uses). It always works, so the studio
 *   can never be locked out, and it is the only way in on a fresh deploy.
 * - **Team accounts**, created by an owner on /studio/team and stored hashed
 *   (scrypt) in studio/accounts.json next to the galleries.
 */

const ACCOUNTS_KEY = 'studio/accounts.json';
const USERNAME = /^[a-z0-9][a-z0-9._-]{1,31}$/;
export const MIN_ACCOUNT_PASSWORD = 8;

export type Role = 'owner' | 'photographer';

export type Account = {
  username: string;
  name: string;
  role: Role;
  passwordHash: string;
  passwordSalt: string;
  createdAt: string;
  createdBy?: string;
};

/** What the rest of the app sees about whoever is signed in. */
export type StudioUser = {
  username: string;
  name: string;
  role: Role;
  /** True for the env-var owner login, which cannot be edited in the UI. */
  builtIn: boolean;
  /**
   * Changes whenever the password changes, so sessions signed with the old
   * one stop working.
   */
  version: string;
};

export function normaliseUsername(value: string): string {
  return value.trim().toLowerCase();
}

export function isValidUsername(value: string): boolean {
  return USERNAME.test(value);
}

export async function listAccounts(): Promise<Account[]> {
  const text = await getText(ACCOUNTS_KEY);
  if (!text) return [];
  try {
    const parsed = JSON.parse(text) as Account[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function saveAccounts(accounts: Account[]): Promise<void> {
  await putText(ACCOUNTS_KEY, JSON.stringify(accounts, null, 2), 'application/json');
}

function builtInOwner(): StudioUser | null {
  const user = process.env.ADMIN_USER;
  const password = process.env.ADMIN_PASSWORD;
  if (!user || !password) return null;
  return {
    username: normaliseUsername(user),
    name: 'Owner',
    role: 'owner',
    builtIn: true,
    version: hmac(`owner|${password}`).slice(0, 16),
  };
}

function toUser(account: Account): StudioUser {
  return {
    username: account.username,
    name: account.name,
    role: account.role,
    builtIn: false,
    version: account.passwordHash.slice(0, 16),
  };
}

/** Looks a user up by username, for validating an existing session. */
export async function findUser(username: string): Promise<StudioUser | null> {
  const owner = builtInOwner();
  if (owner && owner.username === username) return owner;
  const account = (await listAccounts()).find((a) => a.username === username);
  return account ? toUser(account) : null;
}

/** Checks a sign-in attempt. Returns the user, or null. */
export async function authenticate(
  rawUsername: string,
  password: string,
): Promise<StudioUser | null> {
  const username = normaliseUsername(rawUsername);
  if (!username || !password) return null;

  const owner = builtInOwner();
  if (owner && owner.username === username) {
    return safeEqual(password, process.env.ADMIN_PASSWORD ?? '') ? owner : null;
  }

  const account = (await listAccounts()).find((a) => a.username === username);
  if (!account) {
    // Burn comparable time so a wrong username isn't faster than a wrong
    // password.
    await verifyHash(password, 'AAAA', 'AAAA').catch(() => false);
    return null;
  }
  return (await verifyHash(password, account.passwordHash, account.passwordSalt))
    ? toUser(account)
    : null;
}

export async function createAccount(input: {
  username: string;
  name: string;
  role: Role;
  password: string;
  createdBy: string;
}): Promise<string | null> {
  const username = normaliseUsername(input.username);
  if (!isValidUsername(username)) {
    return 'Usernames are 2–32 characters: letters, numbers, dots, dashes.';
  }
  if (input.password.length < MIN_ACCOUNT_PASSWORD) {
    return `Passwords need at least ${MIN_ACCOUNT_PASSWORD} characters.`;
  }
  const accounts = await listAccounts();
  if (
    accounts.some((a) => a.username === username) ||
    builtInOwner()?.username === username
  ) {
    return 'That username is taken.';
  }

  accounts.push({
    username,
    name: input.name.trim().slice(0, 60) || username,
    role: input.role,
    createdAt: new Date().toISOString(),
    createdBy: input.createdBy,
    ...(await hashPassword(input.password)),
  });
  await saveAccounts(accounts);
  return null;
}

export async function setAccountPassword(
  username: string,
  password: string,
): Promise<string | null> {
  if (password.length < MIN_ACCOUNT_PASSWORD) {
    return `Passwords need at least ${MIN_ACCOUNT_PASSWORD} characters.`;
  }
  const accounts = await listAccounts();
  const account = accounts.find((a) => a.username === username);
  if (!account) return 'Account not found.';
  Object.assign(account, await hashPassword(password));
  await saveAccounts(accounts);
  return null;
}

export async function setAccountRole(username: string, role: Role): Promise<void> {
  const accounts = await listAccounts();
  const account = accounts.find((a) => a.username === username);
  if (!account) return;
  account.role = role;
  await saveAccounts(accounts);
}

export async function deleteAccount(username: string): Promise<void> {
  const accounts = await listAccounts();
  await saveAccounts(accounts.filter((a) => a.username !== username));
}

export function ownerLoginConfigured(): boolean {
  return builtInOwner() !== null;
}

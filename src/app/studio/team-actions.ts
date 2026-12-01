'use server';

import { revalidatePath } from 'next/cache';

import {
  authenticate,
  createAccount,
  deleteAccount,
  findUser,
  setAccountPassword,
  setAccountRole,
  type Role,
} from '@/lib/client-galleries/accounts';
import {
  assertAdmin,
  assertOwner,
  startSession,
} from '@/lib/client-galleries/admin-auth';

export type TeamState = { error?: string; message?: string };

function field(formData: FormData, name: string, max = 200): string {
  return String(formData.get(name) ?? '').slice(0, max);
}

function role(value: string): Role {
  return value === 'owner' ? 'owner' : 'photographer';
}

export async function addMemberAction(
  _prev: TeamState,
  formData: FormData,
): Promise<TeamState> {
  const owner = await assertOwner();
  const error = await createAccount({
    name: field(formData, 'name', 60),
    username: field(formData, 'username', 64),
    password: field(formData, 'password', 256),
    role: role(field(formData, 'role')),
    createdBy: owner.username,
  });
  if (error) return { error };
  revalidatePath('/studio/team');
  return { message: 'Account created. Send them their username and password.' };
}

export async function removeMemberAction(username: string): Promise<void> {
  const owner = await assertOwner();
  if (username === owner.username) throw new Error('You cannot remove yourself.');
  await deleteAccount(username);
  revalidatePath('/studio/team');
}

export async function setMemberRoleAction(username: string, next: Role): Promise<void> {
  const owner = await assertOwner();
  if (username === owner.username) throw new Error('You cannot change your own role.');
  await setAccountRole(username, role(next));
  revalidatePath('/studio/team');
}

export async function resetMemberPasswordAction(
  username: string,
  _prev: TeamState,
  formData: FormData,
): Promise<TeamState> {
  const owner = await assertOwner();
  if (username === owner.username) {
    return { error: 'Use "Your password" to change your own.' };
  }
  const error = await setAccountPassword(username, field(formData, 'password', 256));
  if (error) return { error };
  revalidatePath('/studio/team');
  return { message: 'Password changed. They are signed out everywhere.' };
}

export async function changeOwnPasswordAction(
  _prev: TeamState,
  formData: FormData,
): Promise<TeamState> {
  const me = await assertAdmin();
  if (me.builtIn) {
    return {
      error: 'The owner login is set by ADMIN_PASSWORD in the site settings (Vercel).',
    };
  }
  const current = field(formData, 'current', 256);
  const next = field(formData, 'password', 256);
  if (!(await authenticate(me.username, current))) {
    return { error: 'Your current password is wrong.' };
  }
  const error = await setAccountPassword(me.username, next);
  if (error) return { error };

  // The password change rotates this account's session version; keep the
  // person making the change signed in on this device.
  const refreshed = await findUser(me.username);
  if (refreshed) await startSession(refreshed);
  return { message: 'Password changed. Other devices are signed out.' };
}

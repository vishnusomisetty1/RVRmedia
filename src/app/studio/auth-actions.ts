'use server';

import { redirect } from 'next/navigation';

import { authenticate } from '@/lib/client-galleries/accounts';
import {
  endSession,
  safeNext,
  startSession,
} from '@/lib/client-galleries/admin-auth';

export type LoginState = { error?: string };

export async function loginAction(
  _prev: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const username = String(formData.get('username') ?? '').slice(0, 64);
  const password = String(formData.get('password') ?? '').slice(0, 256);
  const user = await authenticate(username, password);

  if (!user) {
    // Slows scripted guessing; a person won't notice.
    await new Promise((resolve) => setTimeout(resolve, 700));
    return { error: 'Wrong username or password.' };
  }

  await startSession(user);
  redirect(safeNext(formData.get('next')));
}

export async function logoutAction(): Promise<void> {
  await endSession();
  redirect('/studio/login');
}

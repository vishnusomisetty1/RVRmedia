'use server';

import { redirect } from 'next/navigation';

import { authenticate } from '@/lib/client-galleries/accounts';
import {
  endSession,
  safeNext,
  startSession,
} from '@/lib/client-galleries/admin-auth';
import { studioReady } from '@/lib/client-galleries/setup';

export type LoginState = { error?: string };

export async function loginAction(
  _prev: LoginState,
  formData: FormData,
): Promise<LoginState> {
  if (!studioReady()) {
    return { error: 'The studio is not set up on this site yet. Reload to see what is missing.' };
  }

  const username = String(formData.get('username') ?? '').slice(0, 64);
  const password = String(formData.get('password') ?? '').slice(0, 256);

  let user;
  try {
    user = await authenticate(username, password);
  } catch (error) {
    console.error('Studio sign-in failed', error);
    return { error: 'Sign-in is unavailable right now. Try again in a minute.' };
  }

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

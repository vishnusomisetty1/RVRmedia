'use server';

import { redirect } from 'next/navigation';

import {
  checkAdminKey,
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

  const key = String(formData.get('key') ?? '').slice(0, 256);
  if (!checkAdminKey(key)) {
    // Slows scripted guessing; a person won't notice.
    await new Promise((resolve) => setTimeout(resolve, 700));
    return { error: "That key isn't right." };
  }

  await startSession();
  redirect(safeNext(formData.get('next')));
}

export async function logoutAction(): Promise<void> {
  await endSession();
  redirect('/studio/login');
}

'use server';

import { redirect } from 'next/navigation';

import { checkPassword, grantAccess } from '@/lib/client-galleries/access';
import { getGallery } from '@/lib/client-galleries/store';

export type UnlockState = { error?: string };

export async function unlockAction(
  id: string,
  _prev: UnlockState,
  formData: FormData,
): Promise<UnlockState> {
  const password = String(formData.get('password') ?? '').slice(0, 128);
  const gallery = await getGallery(id);

  if (gallery && password && (await checkPassword(gallery, password))) {
    await grantAccess(gallery);
    redirect(`/galleries/${id}`);
  }

  // scrypt already makes each guess slow; a flat pause on failure makes
  // scripted guessing slower still without bothering a real client.
  await new Promise((resolve) => setTimeout(resolve, 600));
  return { error: "That password doesn't match. Check the message we sent you." };
}

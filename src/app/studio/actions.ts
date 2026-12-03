'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import { hashPassword, suggestPassword } from '@/lib/client-galleries/access';
import { assertAdmin } from '@/lib/client-galleries/admin-auth';
import { galleryKeys, uploadUrl } from '@/lib/client-galleries/storage';
import {
  createFileName,
  createId,
  deleteGallery,
  deletePhotoFiles,
  getGallery,
  isValidFile,
  saveGallery,
} from '@/lib/client-galleries/store';
import type { ClientGallery, ClientPhoto } from '@/lib/client-galleries/types';

export type FormState = { error?: string; message?: string; password?: string };

const MIN_PASSWORD = 6;

function text(formData: FormData, name: string, max = 200): string {
  return String(formData.get(name) ?? '').trim().slice(0, max);
}

function optionalUrl(value: string): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:'
      ? url.toString()
      : undefined;
  } catch {
    return undefined;
  }
}

function optionalDate(value: string): string | undefined {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined;
}

async function requireGallery(id: string): Promise<ClientGallery> {
  await assertAdmin();
  const gallery = await getGallery(id);
  if (!gallery) throw new Error('Gallery not found.');
  return gallery;
}

function refresh(id?: string) {
  revalidatePath('/studio');
  if (id) {
    revalidatePath(`/studio/galleries/${id}`);
    revalidatePath(`/galleries/${id}`);
  }
}

export async function createGalleryAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await assertAdmin();

  const title = text(formData, 'title', 120);
  const clientName = text(formData, 'clientName', 120);
  const password = text(formData, 'password', 128);

  if (!title) return { error: 'Give the gallery a title.' };
  if (password.length < MIN_PASSWORD) {
    return { error: `Use a password of at least ${MIN_PASSWORD} characters.` };
  }

  const id = createId(title);
  await saveGallery({
    id,
    title,
    clientName,
    eventDate: optionalDate(text(formData, 'eventDate', 10)),
    downloadUrl: optionalUrl(text(formData, 'downloadUrl', 2000)),
    createdAt: new Date().toISOString(),
    createdBy: user.name,
    ...(await hashPassword(password)),
    photos: [],
  });

  refresh();
  redirect(`/studio/galleries/${id}`);
}

export async function updateDetailsAction(
  id: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const gallery = await requireGallery(id);
  const title = text(formData, 'title', 120);
  if (!title) return { error: 'The title cannot be empty.' };

  await saveGallery({
    ...gallery,
    title,
    clientName: text(formData, 'clientName', 120),
    eventDate: optionalDate(text(formData, 'eventDate', 10)),
    downloadUrl: optionalUrl(text(formData, 'downloadUrl', 2000)),
  });
  refresh(id);
  return { message: 'Saved.' };
}

export async function resetPasswordAction(
  id: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const gallery = await requireGallery(id);
  const password = text(formData, 'password', 128) || suggestPassword();
  if (password.length < MIN_PASSWORD) {
    return { error: `Use a password of at least ${MIN_PASSWORD} characters.` };
  }

  // A new hash also invalidates every access cookie signed with the old one.
  await saveGallery({ ...gallery, ...(await hashPassword(password)) });
  refresh(id);
  return {
    message: 'Password changed. Anyone using the old one is locked out.',
    password,
  };
}

/** Hands the browser two upload URLs (grid size + full size) for one photo. */
export async function requestUploadAction(
  id: string,
): Promise<{ file: string; thumbUrl: string; fullUrl: string }> {
  await requireGallery(id);
  const file = createFileName();
  const [thumbUrl, fullUrl] = await Promise.all([
    uploadUrl(galleryKeys.thumb(id, file)),
    uploadUrl(galleryKeys.full(id, file)),
  ]);
  return { file, thumbUrl, fullUrl };
}

/** Records uploaded photos in the gallery, in upload order. */
export async function commitPhotosAction(
  id: string,
  photos: ClientPhoto[],
): Promise<void> {
  const gallery = await requireGallery(id);
  const known = new Set(gallery.photos.map((p) => p.file));

  const clean = photos
    .filter((p) => isValidFile(p.file) && !known.has(p.file))
    .map((p) => ({
      file: p.file,
      name: String(p.name).slice(0, 200) || p.file,
      width: Math.max(1, Math.round(Number(p.width)) || 1),
      height: Math.max(1, Math.round(Number(p.height)) || 1),
    }));

  if (clean.length === 0) return;
  await saveGallery({ ...gallery, photos: [...gallery.photos, ...clean] });
  refresh(id);
}

export async function removePhotoAction(id: string, file: string) {
  const gallery = await requireGallery(id);
  if (!gallery.photos.some((p) => p.file === file)) return;

  await saveGallery({
    ...gallery,
    photos: gallery.photos.filter((p) => p.file !== file),
    coverFile: gallery.coverFile === file ? undefined : gallery.coverFile,
  });
  await deletePhotoFiles(id, file);
  refresh(id);
}

export async function setCoverAction(id: string, file: string) {
  const gallery = await requireGallery(id);
  if (!gallery.photos.some((p) => p.file === file)) return;
  await saveGallery({ ...gallery, coverFile: file });
  refresh(id);
}

export async function deleteGalleryAction(id: string) {
  await requireGallery(id);
  await deleteGallery(id);
  refresh();
  redirect('/studio');
}

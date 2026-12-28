import 'server-only';

import { randomBytes } from 'node:crypto';

import {
  deleteKey,
  deletePrefix,
  galleryKeys,
  getText,
  listGalleryIds,
  putText,
} from './storage';
import type { ClientGallery } from './types';

const ID_PATTERN = /^[a-z0-9-]{6,80}$/;
const FILE_PATTERN = /^[a-z0-9-]{6,64}\.jpg$/;

export function isValidId(id: string): boolean {
  return ID_PATTERN.test(id);
}

export function isValidFile(file: string): boolean {
  return FILE_PATTERN.test(file);
}

/**
 * A readable but unguessable id, e.g. "patel-wedding-k3f9x2mq".
 * The password is the real gate. The random tail just keeps the gallery
 * list from being enumerable.
 */
export function createId(title: string): string {
  const slug = title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
    .replace(/-+$/g, '');
  const tail = randomBytes(6).toString('base64url').toLowerCase().replace(/[^a-z0-9]/g, '');
  return `${slug || 'gallery'}-${tail.padEnd(6, '0').slice(0, 8)}`;
}

export function createFileName(): string {
  return `${Date.now().toString(36)}-${randomBytes(6).toString('hex')}.jpg`;
}

export async function getGallery(id: string): Promise<ClientGallery | null> {
  if (!isValidId(id)) return null;
  const text = await getText(galleryKeys.meta(id));
  if (!text) return null;
  try {
    return JSON.parse(text) as ClientGallery;
  } catch {
    return null;
  }
}

export async function saveGallery(gallery: ClientGallery): Promise<void> {
  await putText(
    galleryKeys.meta(gallery.id),
    JSON.stringify(gallery, null, 2),
    'application/json',
  );
}

export async function listGalleries(): Promise<ClientGallery[]> {
  const ids = await listGalleryIds();
  const galleries = await Promise.all(ids.map((id) => getGallery(id)));
  return galleries
    .filter((g): g is ClientGallery => g !== null)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function deleteGallery(id: string): Promise<void> {
  if (!isValidId(id)) return;
  await deletePrefix(galleryKeys.prefix(id));
}

export async function deletePhotoFiles(id: string, file: string): Promise<void> {
  await Promise.all([
    deleteKey(galleryKeys.thumb(id, file)),
    deleteKey(galleryKeys.full(id, file)),
  ]);
}

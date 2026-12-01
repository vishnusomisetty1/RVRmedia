'use server';

import { revalidatePath } from 'next/cache';

import { hashPassword } from '@/lib/client-galleries/access';
import { assertAdmin } from '@/lib/client-galleries/admin-auth';
import {
  LightroomError,
  fetchRendition,
  isValidAsset,
  jpegSize,
  readAlbum,
  type LightroomAsset,
} from '@/lib/client-galleries/lightroom';
import { galleryKeys, putImage } from '@/lib/client-galleries/storage';
import {
  createFileName,
  createId,
  getGallery,
  saveGallery,
} from '@/lib/client-galleries/store';
import type { ClientPhoto } from '@/lib/client-galleries/types';

export type ImportPlan =
  | { error: string }
  | {
      galleryId: string;
      spaceId: string;
      albumTitle: string;
      assets: LightroomAsset[];
      skipped: number;
    };

export type BatchResult = {
  imported: number;
  failed: { fileName: string; error: string }[];
};

const MAX_BATCH = 6;
const MIN_PASSWORD = 6;

function message(error: unknown): string {
  if (error instanceof LightroomError) return error.message;
  console.error(error);
  return 'Lightroom could not be reached. Try again in a moment.';
}

/** Paste a Lightroom link + client password → new gallery + import plan. */
export async function createFromLightroomAction(
  formData: FormData,
): Promise<ImportPlan> {
  const user = await assertAdmin();

  const link = String(formData.get('lightroomUrl') ?? '');
  const password = String(formData.get('password') ?? '').trim().slice(0, 128);
  if (password.length < MIN_PASSWORD) {
    return { error: `Use a client password of at least ${MIN_PASSWORD} characters.` };
  }

  let album;
  try {
    album = await readAlbum(link);
  } catch (error) {
    return { error: message(error) };
  }

  const title =
    String(formData.get('title') ?? '').trim().slice(0, 120) || album.title.slice(0, 120);
  const eventDate = String(formData.get('eventDate') ?? '');
  const id = createId(title);

  await saveGallery({
    id,
    title,
    clientName: String(formData.get('clientName') ?? '').trim().slice(0, 120),
    eventDate: /^\d{4}-\d{2}-\d{2}$/.test(eventDate) ? eventDate : undefined,
    createdAt: new Date().toISOString(),
    createdBy: user.name,
    lightroomUrl: album.shareUrl,
    ...(await hashPassword(password)),
    photos: [],
  });
  revalidatePath('/studio');

  return {
    galleryId: id,
    spaceId: album.spaceId,
    albumTitle: album.title,
    assets: album.assets,
    skipped: 0,
  };
}

/** Re-reads an album and returns only the photos this gallery lacks. */
export async function planLightroomSyncAction(
  galleryId: string,
  link: string,
): Promise<ImportPlan> {
  await assertAdmin();
  const gallery = await getGallery(galleryId);
  if (!gallery) return { error: 'Gallery not found.' };

  let album;
  try {
    album = await readAlbum(link || gallery.lightroomUrl || '');
  } catch (error) {
    return { error: message(error) };
  }

  if (gallery.lightroomUrl !== album.shareUrl) {
    await saveGallery({ ...gallery, lightroomUrl: album.shareUrl });
  }

  const have = new Set(gallery.photos.map((p) => p.sourceId).filter(Boolean));
  const assets = album.assets.filter((a) => !have.has(a.id));

  return {
    galleryId,
    spaceId: album.spaceId,
    albumTitle: album.title,
    assets,
    skipped: album.assets.length - assets.length,
  };
}

/**
 * Copies a few photos from Lightroom into the gallery's storage.
 *
 * The browser drives the import a batch at a time, so a 500-photo album
 * never has to fit inside one serverless request's time limit, and the
 * photographer sees progress.
 */
export async function importLightroomBatchAction(
  galleryId: string,
  spaceId: string,
  assets: LightroomAsset[],
): Promise<BatchResult> {
  await assertAdmin();
  if (!(await getGallery(galleryId))) {
    throw new Error('Gallery not found.');
  }

  const batch = assets.slice(0, MAX_BATCH);
  const failed: BatchResult['failed'] = [];

  const settled = await Promise.all(
    batch.map(async (asset): Promise<ClientPhoto | null> => {
      const fileName = String(asset.fileName ?? '').slice(0, 200);
      try {
        if (!isValidAsset(asset)) throw new LightroomError('Invalid photo reference.');
        const [full, thumb] = await Promise.all([
          fetchRendition(spaceId, asset.full),
          asset.thumb === asset.full
            ? null
            : fetchRendition(spaceId, asset.thumb),
        ]);
        const size = jpegSize(full);
        if (!size) throw new LightroomError('Unreadable image.');

        const file = createFileName();
        await Promise.all([
          putImage(galleryKeys.full(galleryId, file), full),
          putImage(galleryKeys.thumb(galleryId, file), thumb ?? full),
        ]);
        return { file, name: fileName || file, ...size, sourceId: asset.id };
      } catch (error) {
        failed.push({ fileName, error: message(error) });
        return null;
      }
    }),
  );

  const photos = settled.filter((p): p is ClientPhoto => p !== null);
  if (photos.length > 0) {
    // Re-read right before writing, so the window for a lost update is tiny.
    const gallery = await getGallery(galleryId);
    if (gallery) {
      const have = new Set(gallery.photos.map((p) => p.sourceId).filter(Boolean));
      const fresh = photos.filter((p) => !have.has(p.sourceId));
      await saveGallery({ ...gallery, photos: [...gallery.photos, ...fresh] });
    }
    revalidatePath(`/studio/galleries/${galleryId}`);
    revalidatePath(`/galleries/${galleryId}`);
  }

  return { imported: photos.length, failed };
}

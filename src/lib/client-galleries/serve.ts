import 'server-only';

import { NextResponse } from 'next/server';

import {
  contentDisposition,
  galleryKeys,
  readLocalImage,
  signedReadUrl,
  storageMode,
} from './storage';
import type { ClientGallery } from './types';

/**
 * Responds with one gallery image, after the caller has checked access.
 *
 * With R2 it redirects to a short-lived signed URL, so the browser pulls the
 * bytes straight from Cloudflare (free egress) rather than through Vercel.
 */
export async function servePhoto(
  request: Request,
  gallery: ClientGallery,
  file: string,
): Promise<Response> {
  const photo = gallery.photos.find((p) => p.file === file);
  // Only files this gallery lists, so the key cannot be steered elsewhere.
  if (!photo) {
    return new NextResponse('Not found', { status: 404 });
  }

  const search = new URL(request.url).searchParams;
  const size = search.get('size') === 'full' ? 'full' : 'thumb';
  const download = search.get('download') === '1';
  const key =
    size === 'full'
      ? galleryKeys.full(gallery.id, file)
      : galleryKeys.thumb(gallery.id, file);
  const downloadName = download ? downloadFileName(photo.name) : undefined;

  const privateHeaders = {
    'Cache-Control': 'private, max-age=3000',
    'X-Robots-Tag': 'noindex, nofollow',
  };

  if (storageMode() === 'r2') {
    const url = await signedReadUrl(key, downloadName);
    return NextResponse.redirect(url, { status: 307, headers: privateHeaders });
  }

  const bytes = await readLocalImage(key);
  if (!bytes) {
    return new NextResponse('Not found', { status: 404 });
  }
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      ...privateHeaders,
      'Content-Type': 'image/jpeg',
      ...(downloadName
        ? { 'Content-Disposition': contentDisposition(downloadName) }
        : {}),
    },
  });
}

function downloadFileName(original: string): string {
  const base = original.replace(/\.[^.]+$/, '') || 'photo';
  return `${base}.jpg`;
}

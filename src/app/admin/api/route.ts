import { NextResponse } from 'next/server';

import { isAdmin } from '@/lib/admin-auth';
import {
  abortZip,
  copyZipPart,
  createToken,
  deleteGallery,
  deletePhotos,
  finishZip,
  GALLERY_DAYS,
  getMeta,
  getZipSize,
  isToken,
  putMeta,
  readZip,
  signedPutUrl,
  signedZipPartUrl,
  startZip,
} from '@/lib/galleries';
import { hashPassword } from '@/lib/gallery-password';
import { keys, type GalleryPhoto } from '@/lib/r2';
import { handlePortfolio } from './portfolio';

const FILE_NAME = /^[A-Za-z0-9_-]+\.(jpe?g|png)$/;
const MAX_PHOTOS = 2000;
// Vercel caps a response at 4.5 MB; R2 caps a copied part at 5 GB.
const MAX_READ = 4 * 1024 * 1024;
const MAX_COPY = 64 * 1024 * 1024;

/**
 * Everything the admin page does, as { op, ... } JSON. Photos never pass
 * through here: the browser gets signed URLs and uploads straight to R2.
 */
export async function POST(request: Request) {
  // proxy.ts already guards /admin; repeated so this cannot be exposed by a
  // change to its matcher.
  if (!isAdmin(request.headers.get('authorization'))) {
    return fail('Not signed in.', 401);
  }

  // Browsers attach Basic credentials to cross-site requests too. Requiring
  // JSON forces a preflight that other sites will not pass.
  if (!request.headers.get('content-type')?.startsWith('application/json')) {
    return fail('Expected JSON.', 415);
  }

  const body = await request.json().catch(() => null);

  if (!body || typeof body !== 'object') {
    return fail('Expected JSON.', 400);
  }

  if (body.op === 'create') {
    return NextResponse.json({ token: createToken() });
  }

  if (typeof body.op === 'string' && body.op.startsWith('portfolio-')) {
    return handlePortfolio(body);
  }

  const { token } = body;

  if (typeof token !== 'string' || !isToken(token)) {
    return fail('Unknown gallery.', 400);
  }

  switch (body.op) {
    case 'sign-photo': {
      if (typeof body.file !== 'string' || !FILE_NAME.test(body.file)) {
        return fail('Bad file name.', 400);
      }

      const [original, full, thumb] = await Promise.all([
        signedPutUrl(keys.original(token, body.file)),
        signedPutUrl(keys.full(token, body.file)),
        signedPutUrl(keys.thumb(token, body.file)),
      ]);
      return NextResponse.json({ original, full, thumb });
    }

    case 'start-zip':
      return NextResponse.json({ uploadId: await startZip(token) });

    case 'sign-zip-part':
      if (
        typeof body.uploadId !== 'string' ||
        !isPartNumber(body.part)
      ) {
        return fail('Bad zip part.', 400);
      }
      return NextResponse.json({
        url: await signedZipPartUrl(token, body.uploadId, body.part),
      });

    case 'finish-zip':
      if (typeof body.uploadId !== 'string' || !Number.isInteger(body.parts)) {
        return fail('Bad zip.', 400);
      }
      await finishZip(token, body.uploadId, body.parts);
      return NextResponse.json({ ok: true });

    case 'abort-zip':
      if (typeof body.uploadId !== 'string') {
        return fail('Bad zip.', 400);
      }
      await abortZip(token, body.uploadId);
      return NextResponse.json({ ok: true });

    case 'zip-size':
      return NextResponse.json({ size: await getZipSize(token) });

    case 'read-zip':
      if (!isRange(body.start, body.end, MAX_READ)) {
        return fail('Bad range.', 400);
      }
      return new NextResponse(await readZip(token, body.start, body.end), {
        headers: { 'Content-Type': 'application/octet-stream' },
      });

    case 'copy-zip-part':
      if (
        typeof body.uploadId !== 'string' ||
        !isPartNumber(body.part) ||
        !isRange(body.start, body.end, MAX_COPY)
      ) {
        return fail('Bad zip part.', 400);
      }
      await copyZipPart(token, body.uploadId, body.part, body.start, body.end);
      return NextResponse.json({ ok: true });

    // Both of these are sent last, so a link never shows half an upload.
    case 'publish':
    case 'update': {
      const title = typeof body.title === 'string' ? body.title.trim() : '';

      if (!title || title.length > 120 || !isPhotoList(body.photos)) {
        return fail('A gallery needs a name and photos.', 400);
      }

      // Left out means no change; empty means no password.
      const password =
        typeof body.password === 'string' ? body.password.trim() : undefined;

      if (password && (password.length < 6 || password.length > 200)) {
        return fail('Use at least 6 characters for the password.', 400);
      }

      const passwordHash = password ? await hashPassword(password) : undefined;
      const photos = body.photos.map(({ file, width, height }: GalleryPhoto) => ({
        file,
        width,
        height,
      }));

      if (body.op === 'publish') {
        const createdAt = new Date();
        const expiresAt = new Date(createdAt);
        expiresAt.setDate(expiresAt.getDate() + GALLERY_DAYS);
        await putMeta({
          token,
          title,
          createdAt: createdAt.toISOString(),
          expiresAt: expiresAt.toISOString(),
          passwordHash,
          photos,
        });
        return NextResponse.json({ ok: true });
      }

      const current = await getMeta(token);

      if (!current) {
        return fail('That gallery no longer exists.', 404);
      }

      // The dates stay put: the bucket deletes the first photos on schedule
      // whatever happens to the rest.
      await putMeta({
        ...current,
        title,
        photos,
        passwordHash:
          password === undefined ? current.passwordHash : passwordHash,
      });
      const kept = new Set(photos.map(({ file }: GalleryPhoto) => file));
      await deletePhotos(
        token,
        current.photos.map(({ file }) => file).filter((file) => !kept.has(file)),
      );
      return NextResponse.json({ ok: true });
    }

    // Cleans up new photos after a failed edit; never touches published ones.
    case 'discard-photos': {
      if (
        !Array.isArray(body.files) ||
        body.files.length > MAX_PHOTOS ||
        !body.files.every(
          (file: unknown) => typeof file === 'string' && FILE_NAME.test(file),
        )
      ) {
        return fail('Bad file names.', 400);
      }

      const current = await getMeta(token);
      const live = new Set(current?.photos.map(({ file }) => file));
      await deletePhotos(
        token,
        body.files.filter((file: string) => !live.has(file)),
      );
      return NextResponse.json({ ok: true });
    }

    case 'delete':
      return NextResponse.json({ deleted: await deleteGallery(token) });

    default:
      return fail('Unknown request.', 400);
  }
}

function isPartNumber(value: unknown) {
  return Number.isInteger(value) && Number(value) >= 1 && Number(value) <= 10000;
}

function isRange(start: unknown, end: unknown, max: number) {
  return (
    Number.isInteger(start) &&
    Number.isInteger(end) &&
    Number(start) >= 0 &&
    Number(end) > Number(start) &&
    Number(end) - Number(start) <= max
  );
}

function isPhotoList(value: unknown): value is GalleryPhoto[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.length <= MAX_PHOTOS &&
    value.every(
      (photo) =>
        typeof photo?.file === 'string' &&
        FILE_NAME.test(photo.file) &&
        photo.width > 0 &&
        photo.height > 0,
    )
  );
}

function fail(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

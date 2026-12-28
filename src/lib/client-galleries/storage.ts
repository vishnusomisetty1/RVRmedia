import 'server-only';

import { createHmac, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

import { getBucket, getR2, isR2Configured } from '@/lib/r2';

/**
 * Object storage for client galleries.
 *
 * In production this is Cloudflare R2 (reusing the client in lib/r2.ts).
 * When R2 is not configured and the app is not running in production, it
 * falls back to a folder on disk, so the whole feature can be tried locally
 * without any cloud account.
 *
 * Everything lives under its own prefix, `client-galleries/`, apart from the
 * older `galleries/` layout.
 */

const PREFIX = 'client-galleries';
const SIGNED_URL_TTL = 60 * 60;
const UPLOAD_URL_TTL = 15 * 60;

/** Inside node_modules so it is already git-ignored. Dev only. */
const LOCAL_ROOT = path.join(
  process.cwd(),
  'node_modules',
  '.cache',
  'rvr-client-galleries',
);

export const galleryKeys = {
  meta: (id: string) => `${PREFIX}/${id}/meta.json`,
  thumb: (id: string, file: string) => `${PREFIX}/${id}/thumb/${file}`,
  full: (id: string, file: string) => `${PREFIX}/${id}/full/${file}`,
  prefix: (id: string) => `${PREFIX}/${id}/`,
};

export function storageMode(): 'r2' | 'local' {
  if (isR2Configured()) {
    return 'r2';
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'Client galleries need Cloudflare R2 in production. Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and R2_BUCKET.',
    );
  }
  return 'local';
}

function localPath(key: string): string {
  const resolved = path.resolve(LOCAL_ROOT, key);
  if (!resolved.startsWith(path.resolve(LOCAL_ROOT) + path.sep)) {
    throw new Error('Key escapes the local storage folder.');
  }
  return resolved;
}

export async function getText(key: string): Promise<string | null> {
  try {
    if (storageMode() === 'local') {
      return await readFile(localPath(key), 'utf8');
    }
    const result = await getR2().send(
      new GetObjectCommand({ Bucket: getBucket(), Key: key }),
    );
    return (await result.Body?.transformToString()) ?? null;
  } catch {
    return null;
  }
}

export async function putText(
  key: string,
  body: string,
  contentType: string,
): Promise<void> {
  if (storageMode() === 'local') {
    const file = localPath(key);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, body, 'utf8');
    return;
  }
  await getR2().send(
    new PutObjectCommand({
      Bucket: getBucket(),
      Key: key,
      Body: body,
      ContentType: contentType,
      CacheControl: 'no-store',
    }),
  );
}

/** Gallery ids that have a folder in storage. */
export async function listGalleryIds(): Promise<string[]> {
  if (storageMode() === 'local') {
    try {
      const entries = await readdir(path.join(LOCAL_ROOT, PREFIX), {
        withFileTypes: true,
      });
      return entries.filter((e) => e.isDirectory()).map((e) => e.name);
    } catch {
      return [];
    }
  }

  const ids: string[] = [];
  let cursor: string | undefined;
  do {
    const result = await getR2().send(
      new ListObjectsV2Command({
        Bucket: getBucket(),
        Prefix: `${PREFIX}/`,
        Delimiter: '/',
        ContinuationToken: cursor,
      }),
    );
    for (const entry of result.CommonPrefixes ?? []) {
      const id = entry.Prefix?.split('/')[1];
      if (id) ids.push(id);
    }
    cursor = result.IsTruncated ? result.NextContinuationToken : undefined;
  } while (cursor);
  return ids;
}

export async function deleteKey(key: string): Promise<void> {
  if (storageMode() === 'local') {
    await rm(localPath(key), { force: true });
    return;
  }
  await getR2().send(new DeleteObjectCommand({ Bucket: getBucket(), Key: key }));
}

export async function deletePrefix(prefix: string): Promise<void> {
  if (storageMode() === 'local') {
    await rm(localPath(prefix), { recursive: true, force: true });
    return;
  }

  const bucket = getBucket();
  let cursor: string | undefined;
  do {
    const listed = await getR2().send(
      new ListObjectsV2Command({
        Bucket: bucket,
        Prefix: prefix,
        ContinuationToken: cursor,
      }),
    );
    const objects = (listed.Contents ?? [])
      .map((entry) => entry.Key)
      .filter((key): key is string => Boolean(key))
      .map((Key) => ({ Key }));
    if (objects.length > 0) {
      await getR2().send(
        new DeleteObjectsCommand({ Bucket: bucket, Delete: { Objects: objects } }),
      );
    }
    cursor = listed.IsTruncated ? listed.NextContinuationToken : undefined;
  } while (cursor);
}

/**
 * Where the browser should PUT an image.
 *
 * With R2 it is a presigned URL, so photos go straight from the
 * photographer's browser to Cloudflare and never through Vercel's request
 * size limits. Locally it is a dev-only route under /admin.
 */
export async function uploadUrl(key: string): Promise<string> {
  if (storageMode() === 'local') {
    const params = new URLSearchParams({ key, sig: signKey(key) });
    return `/studio/local-upload?${params}`;
  }
  return getSignedUrl(
    getR2(),
    new PutObjectCommand({
      Bucket: getBucket(),
      Key: key,
      ContentType: 'image/jpeg',
      CacheControl: 'private, max-age=31536000, immutable',
    }),
    { expiresIn: UPLOAD_URL_TTL },
  );
}

/** Server-side image write (used by the Lightroom import). */
export async function putImage(key: string, body: Uint8Array): Promise<void> {
  if (storageMode() === 'local') {
    await putLocalImage(key, body);
    return;
  }
  await getR2().send(
    new PutObjectCommand({
      Bucket: getBucket(),
      Key: key,
      Body: body,
      ContentType: 'image/jpeg',
      CacheControl: 'private, max-age=31536000, immutable',
    }),
  );
}

/** Writes an uploaded image to local storage (dev fallback only). */
export async function putLocalImage(key: string, body: Uint8Array) {
  const file = localPath(key);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, body);
}

export async function readLocalImage(key: string): Promise<Uint8Array | null> {
  try {
    return await readFile(localPath(key));
  } catch {
    return null;
  }
}

/** A short-lived direct R2 URL, so image bytes never pass through Vercel. */
export async function signedReadUrl(
  key: string,
  downloadName?: string,
): Promise<string> {
  return getSignedUrl(
    getR2(),
    new GetObjectCommand({
      Bucket: getBucket(),
      Key: key,
      ResponseContentDisposition: downloadName
        ? contentDisposition(downloadName)
        : undefined,
    }),
    { expiresIn: SIGNED_URL_TTL },
  );
}

export function contentDisposition(name: string): string {
  const ascii = name.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

// Local upload URLs carry an HMAC so the dev upload route only accepts keys
// the server itself handed out.
function signKey(key: string): string {
  return createHmac('sha256', localSecret()).update(key).digest('base64url');
}

export function verifyKeySignature(key: string, sig: string): boolean {
  const expected = Buffer.from(signKey(key));
  const given = Buffer.from(sig);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

function localSecret(): string {
  return process.env.GALLERY_SECRET ?? 'rvr-local-dev-only';
}

import 'server-only';

import { randomBytes } from 'node:crypto';
import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  ListPartsCommand,
  PutObjectCommand,
  UploadPartCommand,
  UploadPartCopyCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

import { getBucket, getR2, keys, type GalleryMeta } from './r2';

/** How long a signed image URL stays valid once handed to a browser. */
const SIGNED_URL_TTL = 60 * 60;

/** How long a client link works. The bucket's delete rule uses the same number. */
export const GALLERY_DAYS = 30;

export function createToken(): string {
  return randomBytes(12).toString('base64url');
}

/**
 * A token from a URL becomes an object key, so keep it to the alphabet
 * randomBytes().toString('base64url') can actually produce.
 */
export function isToken(value: string): boolean {
  return /^[A-Za-z0-9_-]{8,64}$/.test(value);
}

export async function getMeta(token: string): Promise<GalleryMeta | null> {
  if (!isToken(token)) {
    return null;
  }

  try {
    const result = await getR2().send(
      new GetObjectCommand({ Bucket: getBucket(), Key: keys.meta(token) }),
    );
    const body = await result.Body?.transformToString();
    return body ? (JSON.parse(body) as GalleryMeta) : null;
  } catch {
    return null;
  }
}

export async function putMeta(meta: GalleryMeta): Promise<void> {
  await getR2().send(
    new PutObjectCommand({
      Bucket: getBucket(),
      Key: keys.meta(meta.token),
      Body: JSON.stringify(meta, null, 2),
      ContentType: 'application/json',
    }),
  );
}

export async function listGalleries(): Promise<GalleryMeta[]> {
  const result = await getR2().send(
    new ListObjectsV2Command({
      Bucket: getBucket(),
      Prefix: 'galleries/',
      Delimiter: '/',
    }),
  );

  const tokens = (result.CommonPrefixes ?? [])
    .map((entry) => entry.Prefix?.split('/')[1])
    .filter((token): token is string => Boolean(token));

  const metas = await Promise.all(tokens.map((token) => getMeta(token)));

  return metas
    .filter((meta): meta is GalleryMeta => meta !== null)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/**
 * Hands back a short-lived direct URL, so the bytes never pass through Vercel.
 * With a downloadName, the browser saves the file instead of displaying it.
 */
export async function signedUrl(
  key: string,
  { downloadName, ttl = SIGNED_URL_TTL }: { downloadName?: string; ttl?: number } = {},
): Promise<string> {
  return getSignedUrl(
    getR2(),
    new GetObjectCommand({
      Bucket: getBucket(),
      Key: key,
      ResponseContentDisposition: downloadName
        ? `attachment; filename="${downloadName}"`
        : undefined,
    }),
    { expiresIn: ttl },
  );
}

/**
 * Bytes stored under each gallery token, including unfinished galleries.
 * Everything else in the bucket is counted by its top folder.
 */
export async function getStorageByGallery(): Promise<Map<string, number>> {
  const sizes = new Map<string, number>();
  let cursor: string | undefined;

  do {
    const page = await getR2().send(
      new ListObjectsV2Command({
        Bucket: getBucket(),
        ContinuationToken: cursor,
      }),
    );

    for (const { Key, Size } of page.Contents ?? []) {
      const [folder, token] = (Key ?? '').split('/');
      const owner = folder === 'galleries' ? token : folder;
      sizes.set(owner, (sizes.get(owner) ?? 0) + (Size ?? 0));
    }

    cursor = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (cursor);

  return sizes;
}

/** Lets the browser upload one object straight to R2. */
export async function signedPutUrl(key: string): Promise<string> {
  return getSignedUrl(
    getR2(),
    new PutObjectCommand({ Bucket: getBucket(), Key: key }),
    { expiresIn: SIGNED_URL_TTL },
  );
}

/** Zips can pass R2's 5 GB single-upload limit, so they go up in parts. */
export async function startZip(token: string): Promise<string> {
  const { UploadId } = await getR2().send(
    new CreateMultipartUploadCommand({
      Bucket: getBucket(),
      Key: keys.zip(token),
      ContentType: 'application/zip',
    }),
  );
  return UploadId!;
}

export async function signedZipPartUrl(
  token: string,
  uploadId: string,
  part: number,
): Promise<string> {
  return getSignedUrl(
    getR2(),
    new UploadPartCommand({
      Bucket: getBucket(),
      Key: keys.zip(token),
      UploadId: uploadId,
      PartNumber: part,
    }),
    { expiresIn: SIGNED_URL_TTL },
  );
}

/** Reuses bytes of the current zip in the next one, without a download. */
export async function copyZipPart(
  token: string,
  uploadId: string,
  part: number,
  start: number,
  end: number,
): Promise<void> {
  await getR2().send(
    new UploadPartCopyCommand({
      Bucket: getBucket(),
      Key: keys.zip(token),
      UploadId: uploadId,
      PartNumber: part,
      CopySource: `${getBucket()}/${keys.zip(token)}`,
      CopySourceRange: `bytes=${start}-${end - 1}`,
    }),
  );
}

export async function getZipSize(token: string): Promise<number> {
  const { ContentLength } = await getR2().send(
    new HeadObjectCommand({ Bucket: getBucket(), Key: keys.zip(token) }),
  );
  return ContentLength ?? 0;
}

export async function readZip(
  token: string,
  start: number,
  end: number,
): Promise<Uint8Array<ArrayBuffer>> {
  const { Body } = await getR2().send(
    new GetObjectCommand({
      Bucket: getBucket(),
      Key: keys.zip(token),
      Range: `bytes=${start}-${end - 1}`,
    }),
  );
  return new Uint8Array(await Body!.transformToByteArray());
}

export async function finishZip(
  token: string,
  uploadId: string,
  expectedParts: number,
): Promise<void> {
  const target = {
    Bucket: getBucket(),
    Key: keys.zip(token),
    UploadId: uploadId,
  };
  const parts: { ETag?: string; PartNumber?: number }[] = [];
  let marker: string | undefined;

  do {
    const page = await getR2().send(
      new ListPartsCommand({ ...target, PartNumberMarker: marker }),
    );
    for (const { ETag, PartNumber } of page.Parts ?? []) {
      parts.push({ ETag, PartNumber });
    }
    marker = page.IsTruncated ? page.NextPartNumberMarker : undefined;
  } while (marker);

  if (parts.length !== expectedParts) {
    throw new Error(`Zip has ${parts.length} of ${expectedParts} parts.`);
  }

  await getR2().send(
    new CompleteMultipartUploadCommand({
      ...target,
      MultipartUpload: { Parts: parts },
    }),
  );
}

export async function abortZip(token: string, uploadId: string): Promise<void> {
  await getR2().send(
    new AbortMultipartUploadCommand({
      Bucket: getBucket(),
      Key: keys.zip(token),
      UploadId: uploadId,
    }),
  );
}

/** Removes every size of the given photos. */
export async function deletePhotos(
  token: string,
  files: string[],
): Promise<void> {
  const objects = files.flatMap((file) => [
    { Key: keys.original(token, file) },
    { Key: keys.full(token, file) },
    { Key: keys.thumb(token, file) },
  ]);

  for (let index = 0; index < objects.length; index += 1000) {
    await getR2().send(
      new DeleteObjectsCommand({
        Bucket: getBucket(),
        Delete: { Objects: objects.slice(index, index + 1000) },
      }),
    );
  }
}

/** Removes every object under a gallery, in batches R2 will accept. */
export async function deleteGallery(token: string): Promise<number> {
  const bucket = getBucket();
  let deleted = 0;
  let cursor: string | undefined;

  do {
    const listed = await getR2().send(
      new ListObjectsV2Command({
        Bucket: bucket,
        Prefix: keys.prefix(token),
        ContinuationToken: cursor,
      }),
    );

    const objects = (listed.Contents ?? [])
      .map((entry) => entry.Key)
      .filter((key): key is string => Boolean(key))
      .map((Key) => ({ Key }));

    if (objects.length > 0) {
      await getR2().send(
        new DeleteObjectsCommand({
          Bucket: bucket,
          Delete: { Objects: objects },
        }),
      );
      deleted += objects.length;
    }

    cursor = listed.IsTruncated ? listed.NextContinuationToken : undefined;
  } while (cursor);

  return deleted;
}

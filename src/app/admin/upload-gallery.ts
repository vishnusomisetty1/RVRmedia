import type { GalleryPhoto } from '@/lib/r2';
import {
  concat,
  crc32,
  planZip,
  readZipListing,
  sliceSegments,
  type Segment,
  type ZipFile,
} from '@/lib/zip';
import { callAdmin, readAdmin } from './api-client';

const THUMB_WIDTH = 800;
const VIEWER_SIZE = 2048;
const PHOTO_CONCURRENCY = 3;
const PART_CONCURRENCY = 3;
const PART_SIZE = 32 * 1024 * 1024;
const READ_SIZE = 4 * 1024 * 1024;
const ATTEMPTS = 4;

type OnProgress = (fraction: number) => void;

/** Uploads a new album and resolves to its token. */
export async function createGallery(
  { title, password, files }: { title: string; password: string; files: File[] },
  onProgress: OnProgress,
): Promise<string> {
  const { token } = await callAdmin<{ token: string }>({ op: 'create' });
  // Every original is sent twice: on its own, then inside the zip.
  const advance = trackProgress(totalSize(files) * 2, onProgress);

  try {
    const uploaded = await uploadPhotos(token, nameFiles(files, []), advance);
    await uploadZip(
      token,
      planZip(
        [],
        uploaded.map(({ entry }) => entry),
      ),
      advance,
    );
    await publish({
      op: 'publish',
      token,
      title,
      password,
      photos: uploaded.map(({ photo }) => photo),
    });
  } catch (error) {
    // Nothing links to a failed upload, so do not leave it taking up storage.
    await callAdmin({ op: 'delete', token }).catch(() => {});
    throw error;
  }

  return token;
}

/** Renames an album, removes photos from it and adds new ones to the end. */
export async function updateGallery(
  {
    token,
    title,
    password,
    photos,
    removed,
    files,
  }: {
    token: string;
    title: string;
    /** Undefined keeps the current one; empty turns it off. */
    password: string | undefined;
    photos: GalleryPhoto[];
    removed: ReadonlySet<string>;
    files: File[];
  },
  onProgress: OnProgress,
): Promise<void> {
  const kept = photos.filter(({ file }) => !removed.has(file));

  if (files.length === 0 && kept.length === photos.length) {
    await publish({ op: 'update', token, title, password, photos });
    return;
  }

  // Avoid every current name, even removed ones: clients' browsers may still
  // have the old photo cached under it.
  const named = nameFiles(
    files,
    photos.map(({ file }) => file),
  );

  try {
    const { size } = await callAdmin<{ size: number }>({
      op: 'zip-size',
      token,
    });
    const keptNames = new Set(kept.map(({ file }) => file));
    const stored = (
      await readZipListing(size, (start, end) => readZip(token, start, end))
    ).filter(({ name }) => keptNames.has(name));

    if (stored.length !== kept.length) {
      throw new Error('The album zip does not match its photos.');
    }

    const added = totalSize(files);
    const reused = stored.reduce((sum, { start, end }) => sum + end - start, 0);
    const advance = trackProgress(added * 2 + reused, onProgress);
    const uploaded = await uploadPhotos(token, named, advance);
    await uploadZip(
      token,
      planZip(
        stored,
        uploaded.map(({ entry }) => entry),
      ),
      advance,
    );
    await publish({
      op: 'update',
      token,
      title,
      password,
      photos: [...kept, ...uploaded.map(({ photo }) => photo)],
    });
  } catch (error) {
    await callAdmin({
      op: 'discard-photos',
      token,
      files: named.map(({ name }) => name),
    }).catch(() => {});
    throw error;
  }
}

function publish(body: Record<string, unknown>) {
  return withRetry(async () => {
    await callAdmin(body);
  });
}

function totalSize(files: File[]) {
  return files.reduce((sum, file) => sum + file.size, 0);
}

function trackProgress(total: number, onProgress: OnProgress) {
  let done = 0;
  return (bytes: number) => {
    done += bytes;
    onProgress(Math.min(done / total, 1));
  };
}

function uploadPhotos(
  token: string,
  named: { name: string; file: File }[],
  advance: (bytes: number) => void,
) {
  return mapLimit(named, PHOTO_CONCURRENCY, async ({ name, file }) => {
    const result = await uploadPhoto(token, name, file);
    advance(file.size);
    return result;
  });
}

/** Sorts like Finder and makes names URL-safe and unique. */
function nameFiles(files: File[], taken: string[]) {
  const used = new Set(taken.map((name) => name.toLowerCase()));

  return [...files]
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
    .map((file) => {
      const dot = file.name.lastIndexOf('.');
      const ext = file.name.slice(dot).toLowerCase();
      const base =
        file.name.slice(0, dot).replace(/[^A-Za-z0-9_-]+/g, '-') || 'photo';
      let name = `${base}${ext}`;
      for (let n = 2; used.has(name.toLowerCase()); n += 1) {
        name = `${base}-${n}${ext}`;
      }
      used.add(name.toLowerCase());
      return { name, file };
    });
}

async function uploadPhoto(
  token: string,
  name: string,
  file: File,
): Promise<{ photo: GalleryPhoto; entry: ZipFile }> {
  const crc = crc32(new Uint8Array(await file.arrayBuffer()));
  const { full, thumb, width, height } = await resize(file);

  await withRetry(async () => {
    const urls = await callAdmin<Record<'original' | 'full' | 'thumb', string>>(
      { op: 'sign-photo', token, file: name },
    );
    await Promise.all([
      put(urls.original, file),
      put(urls.full, full),
      put(urls.thumb, thumb),
    ]);
  });

  return {
    photo: { file: name, width, height },
    entry: { name, data: file, crc },
  };
}

async function resize(file: File) {
  let bitmap: ImageBitmap;

  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error(`${file.name} could not be opened as a photo.`);
  }

  const scale = Math.min(1, VIEWER_SIZE / Math.max(bitmap.width, bitmap.height));
  const large = draw(bitmap, bitmap.width * scale, bitmap.height * scale);
  bitmap.close();
  const thumbScale = Math.min(1, THUMB_WIDTH / large.width);
  const small = draw(large, large.width * thumbScale, large.height * thumbScale);

  return {
    full: await toJpeg(large, 0.85),
    thumb: await toJpeg(small, 0.78),
    width: large.width,
    height: large.height,
  };
}

function draw(source: ImageBitmap | HTMLCanvasElement, width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const context = canvas.getContext('2d')!;
  context.imageSmoothingQuality = 'high';
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function toJpeg(canvas: HTMLCanvasElement, quality: number) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error('Could not resize a photo.')),
      'image/jpeg',
      quality,
    ),
  );
}

/**
 * Sends the zip in equal parts, as R2 requires. A part made purely of the
 * existing zip is copied inside R2; only the rest goes over the network.
 */
async function uploadZip(
  token: string,
  segments: Segment[],
  advance: (bytes: number) => void,
) {
  const size = segments.reduce((sum, segment) => sum + segment.size, 0);
  const { uploadId } = await callAdmin<{ uploadId: string }>({
    op: 'start-zip',
    token,
  });
  const parts = Array.from(
    { length: Math.ceil(size / PART_SIZE) },
    (_, index) => index + 1,
  );

  try {
    await mapLimit(parts, PART_CONCURRENCY, async (part) => {
      const pieces = sliceSegments(
        segments,
        (part - 1) * PART_SIZE,
        part * PART_SIZE,
      );
      const [first] = pieces;

      await withRetry(async () => {
        if (pieces.length === 1 && 'storedAt' in first) {
          await callAdmin({
            op: 'copy-zip-part',
            token,
            uploadId,
            part,
            start: first.storedAt,
            end: first.storedAt + first.size,
          });
          return;
        }

        const chunk = new Blob(
          await Promise.all(
            pieces.map((piece) =>
              'blob' in piece
                ? piece.blob
                : readZip(token, piece.storedAt, piece.storedAt + piece.size),
            ),
          ),
        );
        const { url } = await callAdmin<{ url: string }>({
          op: 'sign-zip-part',
          token,
          uploadId,
          part,
        });
        await put(url, chunk);
      });
      advance(pieces.reduce((sum, piece) => sum + piece.size, 0));
    });
    await callAdmin({ op: 'finish-zip', token, uploadId, parts: parts.length });
  } catch (error) {
    await callAdmin({ op: 'abort-zip', token, uploadId }).catch(() => {});
    throw error;
  }
}

/** Reads bytes of the current zip, in pieces small enough for Vercel. */
async function readZip(token: string, start: number, end: number) {
  const chunks: Uint8Array[] = [];

  for (let at = start; at < end; at += READ_SIZE) {
    chunks.push(
      await readAdmin({
        op: 'read-zip',
        token,
        start: at,
        end: Math.min(at + READ_SIZE, end),
      }),
    );
  }

  return concat(chunks);
}

async function put(url: string, body: Blob) {
  const response = await fetch(url, { method: 'PUT', body }).catch(() => {
    throw new Error(
      'Could not reach photo storage. Check your internet, and that the bucket allows uploads from this site.',
    );
  });

  if (!response.ok) {
    throw new Error(`Photo storage refused an upload (${response.status}).`);
  }
}

async function withRetry(run: () => Promise<void>) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await run();
    } catch (error) {
      if (attempt === ATTEMPTS) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** attempt));
    }
  }
}

/** Runs a few at a time, and stops starting new ones after a failure. */
async function mapLimit<T, R>(
  items: T[],
  limit: number,
  run: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  let failed = false;

  const workers = await Promise.allSettled(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length && !failed) {
        const index = next;
        next += 1;
        try {
          results[index] = await run(items[index]);
        } catch (error) {
          failed = true;
          throw error;
        }
      }
    }),
  );

  const failure = workers.find((worker) => worker.status === 'rejected');
  if (failure) {
    throw failure.reason;
  }

  return results;
}

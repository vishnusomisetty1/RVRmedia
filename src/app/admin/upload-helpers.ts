import { FULL, type Crop } from './portfolio/crop';

const VIEWER_SIZE = 2048;
const PREVIEW_SIZE = 400;
const ATTEMPTS = 4;

export type OnProgress = (fraction: number) => void;

export function totalSize(files: File[]) {
  return files.reduce((sum, file) => sum + file.size, 0);
}

export function trackProgress(total: number, onProgress: OnProgress) {
  let done = 0;
  return (bytes: number) => {
    done += bytes;
    onProgress(Math.min(done / total, 1));
  };
}

/** Makes the viewer and grid copies, which drop all camera metadata. */
export async function resize(file: File, thumbWidth: number, crop?: Crop) {
  const large = await drawFile(file, VIEWER_SIZE, crop);
  const thumbScale = Math.min(1, thumbWidth / large.width);
  const small = draw(large, large.width * thumbScale, large.height * thumbScale);

  return {
    full: await toJpeg(large, 0.85),
    thumb: await toJpeg(small, 0.78),
    width: large.width,
    height: large.height,
  };
}

let previews: Promise<unknown> = Promise.resolve();

/**
 * A small copy for the screen. Made one at a time, because every full-size
 * photo takes about 100 MB of memory while it is open.
 */
export function makePreview(
  file: File,
  crop: Crop | undefined,
  isWanted: () => boolean,
): Promise<Blob | null> {
  const preview = previews.then(async () =>
    isWanted()
      ? toJpeg(await drawFile(file, PREVIEW_SIZE, crop), 0.8)
      : null,
  );
  previews = preview.catch(() => {});
  return preview;
}

/** Draws a photo, or the cropped part of it, no larger than maxSize. */
async function drawFile(file: File, maxSize: number, crop: Crop = FULL) {
  let bitmap: ImageBitmap;

  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error(`${file.name} could not be opened as a photo.`);
  }

  const width = bitmap.width * crop.width;
  const height = bitmap.height * crop.height;
  const scale = Math.min(1, maxSize / Math.max(width, height));
  const canvas = draw(bitmap, width * scale, height * scale, crop);
  bitmap.close();
  return canvas;
}

function draw(
  source: ImageBitmap | HTMLCanvasElement,
  width: number,
  height: number,
  crop: Crop = FULL,
) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const context = canvas.getContext('2d')!;
  context.imageSmoothingQuality = 'high';
  context.drawImage(
    source,
    source.width * crop.x,
    source.height * crop.y,
    source.width * crop.width,
    source.height * crop.height,
    0,
    0,
    canvas.width,
    canvas.height,
  );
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

export async function put(url: string, body: Blob) {
  const response = await fetch(url, { method: 'PUT', body }).catch(() => {
    throw new Error(
      'Could not reach photo storage. Check your internet, and that the bucket allows uploads from this site.',
    );
  });

  if (!response.ok) {
    throw new Error(`Photo storage refused an upload (${response.status}).`);
  }
}

export async function withRetry(run: () => Promise<void>) {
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
export async function mapLimit<T, R>(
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

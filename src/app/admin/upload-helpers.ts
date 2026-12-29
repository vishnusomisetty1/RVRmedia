const VIEWER_SIZE = 2048;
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
export async function resize(file: File, thumbWidth: number) {
  let bitmap: ImageBitmap;

  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error(`${file.name} could not be opened as a photo.`);
  }

  const scale = Math.min(1, VIEWER_SIZE / Math.max(bitmap.width, bitmap.height));
  const large = draw(bitmap, bitmap.width * scale, bitmap.height * scale);
  bitmap.close();
  const thumbScale = Math.min(1, thumbWidth / large.width);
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

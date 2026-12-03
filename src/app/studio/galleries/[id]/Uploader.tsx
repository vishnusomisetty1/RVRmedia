'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useRef, useState } from 'react';

import type { ClientPhoto } from '@/lib/client-galleries/types';

import { commitPhotosAction, requestUploadAction } from '../../actions';
import { Panel } from '../../ui';

/** Long edge for the collage tiles (sharp on 2x screens). */
const THUMB_EDGE = 1200;
/** Long edge for the lightbox and client downloads. */
const FULL_EDGE = 2560;
const CONCURRENCY = 3;

type Job = {
  id: number;
  name: string;
  status: 'waiting' | 'working' | 'done' | 'failed';
  error?: string;
};

/**
 * Re-encodes each photo in the browser before it leaves the machine:
 * two sizes, JPEG, and no EXIF (camera, capture time, GPS) since canvas
 * re-encoding drops all metadata.
 */
export default function Uploader({ galleryId }: { galleryId: string }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [dragging, setDragging] = useState(false);
  const [running, setRunning] = useState(false);

  const update = useCallback((id: number, patch: Partial<Job>) => {
    setJobs((all) => all.map((job) => (job.id === id ? { ...job, ...patch } : job)));
  }, []);

  async function start(files: File[]) {
    const images = files.filter(
      (f) => f.type.startsWith('image/') || /\.(jpe?g|png|webp|heic)$/i.test(f.name),
    );
    if (images.length === 0 || running) return;

    const base = Date.now();
    const queue = images.map((file, index) => ({ id: base + index, file }));
    setJobs(queue.map(({ id, file }) => ({ id, name: file.name, status: 'waiting' })));
    setRunning(true);

    // Commits are chained so each read-modify-write of the gallery record
    // finishes before the next starts.
    let commits = Promise.resolve();
    let sinceRefresh = 0;
    let cursor = 0;

    async function worker() {
      while (cursor < queue.length) {
        const { id, file } = queue[cursor++];
        update(id, { status: 'working' });
        try {
          const photo = await uploadOne(galleryId, file);
          // One failed commit must not poison the ones queued behind it.
          const mine = commits
            .catch(() => undefined)
            .then(async () => {
              await commitPhotosAction(galleryId, [photo]);
              if (++sinceRefresh >= 6) {
                sinceRefresh = 0;
                router.refresh();
              }
            });
          commits = mine;
          await mine;
          update(id, { status: 'done' });
        } catch (error) {
          update(id, {
            status: 'failed',
            error: error instanceof Error ? error.message : 'Upload failed',
          });
        }
      }
    }

    await Promise.all(
      Array.from({ length: Math.min(CONCURRENCY, queue.length) }, worker),
    );
    setRunning(false);
    router.refresh();
  }

  const done = jobs.filter((j) => j.status === 'done').length;
  const failed = jobs.filter((j) => j.status === 'failed');
  const progress = jobs.length ? (done + failed.length) / jobs.length : 0;

  return (
    <Panel title="Add photos">
      <div
        role="button"
        tabIndex={0}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click();
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          start(Array.from(e.dataTransfer.files));
        }}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-6 py-12 text-center transition-colors focus:outline-none focus-visible:ring-4 focus-visible:ring-orchid/30 ${
          dragging
            ? 'border-orchid bg-orchid/10'
            : 'border-cream/15 hover:border-orchid/60'
        } ${running ? 'pointer-events-none opacity-60' : ''}`}
      >
        <p className="font-display text-2xl text-cream">
          Drop photos here
        </p>
        <p className="mt-2 text-sm text-cream/50">
          or click to choose. JPEG, PNG or WebP. Resized and stripped of
          camera and location data before upload.
        </p>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          hidden
          onChange={(e) => {
            start(Array.from(e.target.files ?? []));
            e.target.value = '';
          }}
        />
      </div>

      {jobs.length > 0 ? (
        <div className="mt-5" aria-live="polite">
          <div className="mb-2 flex justify-between text-xs font-semibold uppercase tracking-[0.2em] text-cream/60">
            <span>{running ? 'Uploading' : 'Finished'}</span>
            <span className="tabular-nums">
              {done} / {jobs.length}
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-cream/10">
            <div
              className="h-full rounded-full bg-orchid transition-[width] duration-300"
              style={{ width: `${progress * 100}%` }}
            />
          </div>
          {failed.length > 0 ? (
            <ul className="mt-4 space-y-1 text-sm text-orchid">
              {failed.map((job) => (
                <li key={job.id}>
                  {job.name}: {job.error}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </Panel>
  );
}

async function uploadOne(galleryId: string, file: File): Promise<ClientPhoto> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(
    () => {
      throw new Error("This browser can't read that file type.");
    },
  );

  try {
    const full = await encode(bitmap, FULL_EDGE, 0.9);
    const thumb = await encode(bitmap, THUMB_EDGE, 0.82);
    const slot = await requestUploadAction(galleryId);

    await Promise.all([put(slot.fullUrl, full.blob), put(slot.thumbUrl, thumb.blob)]);

    return {
      file: slot.file,
      name: file.name,
      width: full.width,
      height: full.height,
    };
  } finally {
    bitmap.close();
  }
}

async function encode(
  bitmap: ImageBitmap,
  maxEdge: number,
  quality: number,
): Promise<{ blob: Blob; width: number; height: number }> {
  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is unavailable.');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, width, height);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', quality),
  );
  if (!blob) throw new Error('Could not encode the image.');
  return { blob, width, height };
}

async function put(url: string, blob: Blob) {
  const response = await fetch(url, {
    method: 'PUT',
    body: blob,
    headers: { 'Content-Type': 'image/jpeg' },
  });
  if (!response.ok) {
    throw new Error(`Upload rejected (${response.status}).`);
  }
}

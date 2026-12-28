'use client';

import { useState, useTransition } from 'react';

import type { ClientPhoto } from '@/lib/client-galleries/types';

import { removePhotoAction, setCoverAction } from '../../actions';
import { Panel } from '../../ui';

export default function PhotoManager({
  galleryId,
  photos,
  coverFile,
}: {
  galleryId: string;
  photos: ClientPhoto[];
  coverFile?: string;
}) {
  const [pending, startTransition] = useTransition();
  const [busyFile, setBusyFile] = useState<string | null>(null);

  function run(file: string, task: () => Promise<void>) {
    setBusyFile(file);
    startTransition(async () => {
      await task();
      setBusyFile(null);
    });
  }

  return (
    <Panel title={`Photos (${photos.length})`}>
      {photos.length === 0 ? (
        <p className="text-sm text-cream/45">
          Nothing here yet. Upload photos above.
        </p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {photos.map((photo) => {
            const isCover = photo.file === coverFile;
            const busy = pending && busyFile === photo.file;
            return (
              <li
                key={photo.file}
                className={`group relative aspect-square overflow-hidden rounded-md bg-cream/5 ${
                  busy ? 'opacity-40' : ''
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/studio/galleries/${galleryId}/photo/${photo.file}`}
                  alt={photo.name}
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
                {isCover ? (
                  <span className="absolute left-2 top-2 rounded-full bg-violet px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-cream">
                    Cover
                  </span>
                ) : null}
                <div className="absolute inset-x-0 bottom-0 flex justify-between gap-1 bg-gradient-to-t from-black/80 to-transparent p-2 opacity-100 transition-opacity sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
                  {!isCover ? (
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() =>
                        run(photo.file, () => setCoverAction(galleryId, photo.file))
                      }
                      className="rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.15em] text-white backdrop-blur hover:bg-white hover:text-black"
                    >
                      Cover
                    </button>
                  ) : (
                    <span />
                  )}
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => {
                      if (window.confirm(`Remove ${photo.name}?`)) {
                        run(photo.file, () => removePhotoAction(galleryId, photo.file));
                      }
                    }}
                    className="rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.15em] text-white backdrop-blur hover:bg-wine"
                  >
                    Remove
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

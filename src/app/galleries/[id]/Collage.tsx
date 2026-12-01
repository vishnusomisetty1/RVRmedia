'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import {
  coverPhoto,
  type ClientPhoto,
  type PublicGallery,
} from '@/lib/client-galleries/types';

const SWIPE_THRESHOLD = 50;

/**
 * The client's view: a full-bleed cover, then every photo in a justified
 * collage. Rows are packed with pure CSS flexbox (each tile grows in
 * proportion to its aspect ratio), so the layout is right on first paint and
 * reflows on any screen width without measuring anything in JavaScript.
 */
export default function Collage({ gallery }: { gallery: PublicGallery }) {
  const [active, setActive] = useState<number | null>(null);
  const cover = coverPhoto(gallery);
  const src = (photo: ClientPhoto, size: 'thumb' | 'full' = 'thumb') =>
    `/galleries/${gallery.id}/photo/${photo.file}${size === 'full' ? '?size=full' : ''}`;

  const meta = [gallery.clientName, formatDate(gallery.eventDate)]
    .filter(Boolean)
    .join('  ·  ');

  return (
    <main className="min-h-screen bg-ink pb-24">
      {/* Cover */}
      <section className="relative flex h-[78vh] min-h-[460px] items-end overflow-hidden">
        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={src(cover, 'full')}
            alt=""
            className="cover-zoom absolute inset-0 h-full w-full object-cover"
          />
        ) : null}
        <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/40 to-ink/10" />
        <div className="relative mx-auto w-full max-w-[1800px] px-4 pb-14 text-center sm:px-8">
          <p className="rise-in text-xs font-semibold uppercase tracking-[0.45em] text-cream/75">
            RVR Media presents
          </p>
          <h1 className="rise-in mt-4 font-display text-5xl font-normal leading-[1.05] text-cream drop-shadow-lg md:text-7xl lg:text-8xl">
            {gallery.title}
          </h1>
          {meta ? (
            <p className="rise-in mt-5 text-sm uppercase tracking-[0.3em] text-cream/70">
              {meta}
            </p>
          ) : null}
          <div className="ruler-grow mx-auto mt-8 h-px w-24 bg-orchid" />
        </div>
      </section>

      {/* Toolbar */}
      <div className="mx-auto flex max-w-[1800px] flex-wrap items-center justify-between gap-4 px-4 py-8 sm:px-8">
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-cream/50">
          {gallery.photos.length} photographs
        </p>
        {gallery.downloadUrl ? (
          <a
            href={gallery.downloadUrl}
            target="_blank"
            rel="noreferrer"
            className="rounded-full bg-violet px-6 py-3 text-xs font-semibold uppercase tracking-[0.2em] text-cream transition-colors hover:bg-violet-dark"
          >
            Download full resolution
          </a>
        ) : null}
      </div>

      {/* Collage */}
      {gallery.photos.length === 0 ? (
        <p className="px-4 py-20 text-center text-cream/50">
          Your photos are being prepared. Check back soon.
        </p>
      ) : (
        <div className="collage mx-auto flex max-w-[1800px] flex-wrap gap-1.5 px-1.5 sm:gap-2 sm:px-8">
          {gallery.photos.map((photo, index) => {
            const ratio = photo.width / photo.height;
            return (
              <button
                key={photo.file}
                type="button"
                onClick={() => setActive(index)}
                aria-label={`Open photo ${index + 1} of ${gallery.photos.length}`}
                className="group relative overflow-hidden bg-surface focus:outline-none focus-visible:ring-4 focus-visible:ring-orchid/50"
                style={{
                  flexGrow: ratio,
                  flexBasis: `calc(var(--row) * ${ratio})`,
                }}
              >
                <span
                  className="block"
                  style={{ paddingBottom: `${100 / ratio}%` }}
                />
                <FadeImage
                  src={src(photo)}
                  className="absolute inset-0 h-full w-full object-cover transition-[transform,filter,opacity] duration-700 ease-out group-hover:scale-[1.035] group-hover:brightness-110"
                />
              </button>
            );
          })}
          {/* Absorbs the leftover space so the last row keeps its height. */}
          <span aria-hidden style={{ flexGrow: 1e6 }} />
        </div>
      )}

      {active !== null ? (
        <Viewer
          gallery={gallery}
          index={active}
          src={src}
          onClose={() => setActive(null)}
          onIndex={setActive}
        />
      ) : null}

      <style>{`
        .collage { --row: 150px; }
        @media (min-width: 640px) { .collage { --row: 210px; } }
        @media (min-width: 1024px) { .collage { --row: 250px; } }
        @media (min-width: 1536px) { .collage { --row: 300px; } }
        @keyframes coverZoom { from { transform: scale(1.08); } to { transform: scale(1); } }
        .cover-zoom { animation: coverZoom 2400ms cubic-bezier(0.16, 1, 0.3, 1) both; }
        @media (prefers-reduced-motion: reduce) { .cover-zoom { animation: none; } }
      `}</style>
    </main>
  );
}

function FadeImage({ src, className }: { src: string; className: string }) {
  const ref = useRef<HTMLImageElement>(null);
  const [loaded, setLoaded] = useState(false);

  // Cached images can finish before hydration attaches onLoad.
  useEffect(() => {
    if (ref.current?.complete) setLoaded(true);
  }, []);

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={ref}
      src={src}
      alt=""
      loading="lazy"
      decoding="async"
      draggable={false}
      onLoad={() => setLoaded(true)}
      className={`${className} ${loaded ? 'opacity-100' : 'opacity-0'}`}
    />
  );
}

function Viewer({
  gallery,
  index,
  src,
  onClose,
  onIndex,
}: {
  gallery: PublicGallery;
  index: number;
  src: (photo: ClientPhoto, size?: 'thumb' | 'full') => string;
  onClose: () => void;
  onIndex: (index: number) => void;
}) {
  const photos = gallery.photos;
  const photo = photos[index];
  const many = photos.length > 1;
  const touch = useRef<{ x: number; y: number } | null>(null);

  const step = useCallback(
    (direction: 1 | -1) =>
      onIndex((index + direction + photos.length) % photos.length),
    [index, onIndex, photos.length],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      else if (event.key === 'ArrowRight') step(1);
      else if (event.key === 'ArrowLeft') step(-1);
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose, step]);

  // Warm the neighbours so flipping feels instant.
  useEffect(() => {
    if (!many) return;
    for (const offset of [1, -1]) {
      const next = photos[(index + offset + photos.length) % photos.length];
      const img = new Image();
      img.src = src(next, 'full');
    }
  }, [index, many, photos, src]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Photo ${index + 1} of ${photos.length}`}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/95 p-4 sm:p-10"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onTouchStart={(e) => {
        touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      }}
      onTouchEnd={(e) => {
        const start = touch.current;
        touch.current = null;
        if (!start || !many) return;
        const dx = e.changedTouches[0].clientX - start.x;
        const dy = e.changedTouches[0].clientY - start.y;
        if (Math.abs(dx) > SWIPE_THRESHOLD && Math.abs(dx) > Math.abs(dy)) {
          step(dx < 0 ? 1 : -1);
        }
      }}
    >
      <div className="absolute left-4 top-4 z-10 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-sm font-semibold tabular-nums text-white backdrop-blur">
        {index + 1} / {photos.length}
      </div>

      <div className="absolute right-4 top-4 z-10 flex gap-2">
        <a
          href={`${src(photo, 'full')}&download=1`}
          className="rounded-full border border-white/20 bg-white/10 px-4 py-2 text-sm font-semibold text-white backdrop-blur transition-colors hover:bg-white hover:text-black"
        >
          Download
        </a>
        <button
          type="button"
          onClick={onClose}
          autoFocus
          className="rounded-full border border-white/20 bg-white/10 px-4 py-2 text-sm font-semibold text-white backdrop-blur transition-colors hover:bg-white hover:text-black focus:outline-none focus-visible:ring-4 focus-visible:ring-white/30"
        >
          Close
        </button>
      </div>

      {many ? (
        <>
          <Arrow direction="previous" onClick={() => step(-1)} />
          <Arrow direction="next" onClick={() => step(1)} />
        </>
      ) : null}

      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        key={photo.file}
        src={src(photo, 'full')}
        alt=""
        draggable={false}
        className="max-h-full max-w-full select-none object-contain"
        style={{ aspectRatio: `${photo.width} / ${photo.height}` }}
      />
    </div>
  );
}

function Arrow({
  direction,
  onClick,
}: {
  direction: 'previous' | 'next';
  onClick: () => void;
}) {
  const next = direction === 'next';
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={next ? 'Next photo' : 'Previous photo'}
      className={`absolute top-1/2 z-10 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white backdrop-blur transition-colors hover:bg-white hover:text-black focus:outline-none focus-visible:ring-4 focus-visible:ring-white/30 ${
        next ? 'right-3 sm:right-6' : 'left-3 sm:left-6'
      }`}
    >
      <svg
        viewBox="0 0 24 24"
        className="h-6 w-6"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d={next ? 'M9 5l7 7-7 7' : 'M15 5l-7 7 7 7'} />
      </svg>
    </button>
  );
}

function formatDate(value?: string) {
  if (!value) return '';
  return new Date(`${value}T12:00:00`).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

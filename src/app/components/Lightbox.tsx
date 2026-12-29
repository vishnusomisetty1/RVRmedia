'use client';

import Image from 'next/image';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent,
} from 'react';
import { createPortal } from 'react-dom';

import type { GalleryItem } from '@/lib/gallery';

const SWIPE_THRESHOLD = 50;

/**
 * Shared state for the fullscreen photo viewer: which photo is open, plus
 * Escape / arrow-key handling and a scroll lock while it is up. Used by both
 * the portfolio masonry grid and the home page film strip.
 */
export function useLightbox(itemCount: number) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const open = useCallback((index: number) => setActiveIndex(index), []);
  const close = useCallback(() => setActiveIndex(null), []);

  const step = useCallback(
    (direction: 1 | -1) => {
      setActiveIndex((current) =>
        current === null
          ? current
          : (current + direction + itemCount) % itemCount,
      );
    },
    [itemCount],
  );

  useEffect(() => {
    if (activeIndex === null) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        close();
      } else if (event.key === 'ArrowRight') {
        step(1);
      } else if (event.key === 'ArrowLeft') {
        step(-1);
      }
    };

    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [activeIndex, close, step]);

  return { activeIndex, open, close, step };
}

export function Lightbox({
  items,
  index,
  onClose,
  onStep,
  downloadable = false,
}: {
  items: GalleryItem[];
  index: number;
  onClose: () => void;
  onStep: (direction: 1 | -1) => void;
  downloadable?: boolean;
}) {
  const item = items[index];
  const hasMultiple = items.length > 1;
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  // Load the neighbouring photos in the background so flipping feels instant.
  const neighbours = hasMultiple
    ? [
        items[(index + 1) % items.length],
        items[(index - 1 + items.length) % items.length],
      ].filter((neighbour) => neighbour !== item && isStillImage(neighbour))
    : [];

  // Rendered on the body: inside an animated (transformed) section, `fixed`
  // would size the viewer to that section and push Close off the screen.
  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/95 p-4 sm:p-8"
      role="dialog"
      aria-modal="true"
      aria-label={`${formatTitle(item.name)} preview`}
      onClick={(event) => {
        if (isOutsidePhoto(event)) {
          onClose();
        }
      }}
      onTouchStart={(event) => {
        const touch = event.touches[0];
        touchStart.current = { x: touch.clientX, y: touch.clientY };
      }}
      onTouchEnd={(event) => {
        const start = touchStart.current;
        touchStart.current = null;

        if (!start || !hasMultiple) {
          return;
        }

        const touch = event.changedTouches[0];
        const deltaX = touch.clientX - start.x;
        const deltaY = touch.clientY - start.y;

        if (
          Math.abs(deltaX) > SWIPE_THRESHOLD &&
          Math.abs(deltaX) > Math.abs(deltaY)
        ) {
          onStep(deltaX < 0 ? 1 : -1);
        }
      }}
    >
      <div className="absolute left-4 top-4 z-10 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-sm font-semibold tabular-nums text-white backdrop-blur">
        {index + 1} / {items.length}
      </div>

      <button
        type="button"
        onClick={onClose}
        className="absolute right-4 top-4 z-10 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-sm font-semibold text-white backdrop-blur transition-colors hover:bg-white hover:text-black focus:outline-none focus-visible:ring-4 focus-visible:ring-white/30"
      >
        Close
      </button>

      {downloadable ? (
        <a
          href={item.downloadSrc ?? item.src}
          download
          className="absolute right-28 top-4 z-10 rounded-full border border-white/20 bg-violet px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-violet-dark focus:outline-none focus-visible:ring-4 focus-visible:ring-white/30"
        >
          Download
        </a>
      ) : null}

      {hasMultiple ? (
        <>
          <NavButton direction="previous" onClick={() => onStep(-1)} />
          <NavButton direction="next" onClick={() => onStep(1)} />
        </>
      ) : null}

      <div className="relative flex h-full w-full max-w-6xl items-center justify-center">
        {item.type === 'video' ? (
          <video
            key={item.src}
            src={item.src}
            className="max-h-full max-w-full rounded-lg object-contain"
            controls
            autoPlay
            playsInline
          />
        ) : item.type === 'raw' && !item.previewSrc ? (
          <div className="max-w-md rounded-lg border border-white/15 bg-white/10 p-8 text-center text-white backdrop-blur">
            <p className="text-sm font-semibold uppercase tracking-[0.3em] text-white/60">
              Sony RAW
            </p>
            <h3 className="mt-4 text-2xl font-semibold">
              {formatTitle(item.name)}
            </h3>
            <p className="mt-3 text-sm text-white/70">
              A web preview has not been generated for this file yet.
            </p>
            <a
              href={item.src}
              className="mt-6 inline-flex rounded-full bg-white px-5 py-2 text-sm font-semibold text-black transition-colors hover:bg-white/85"
            >
              Download RAW
            </a>
          </div>
        ) : (
          <Image
            key={item.src}
            src={item.previewSrc ?? item.src}
            unoptimized={item.unoptimized}
            alt={formatTitle(item.name)}
            fill
            priority
            sizes="100vw"
            className="select-none object-contain"
            draggable={false}
          />
        )}

        {neighbours.map((neighbour) => (
          <Image
            key={`preload-${neighbour.src}`}
            src={neighbour.previewSrc ?? neighbour.src}
            unoptimized={neighbour.unoptimized}
            alt=""
            aria-hidden
            fill
            sizes="100vw"
            loading="eager"
            className="pointer-events-none invisible object-contain"
          />
        ))}
      </div>
    </div>,
    document.body,
  );
}

/** Whether a click landed on the dark area rather than a photo or control. */
function isOutsidePhoto(event: MouseEvent<HTMLElement>) {
  const target = event.target as HTMLElement;

  if (!(target instanceof HTMLImageElement)) {
    return target === event.currentTarget || target.tagName === 'DIV';
  }

  // The image element fills the viewer, with empty bands around the photo.
  const box = target.getBoundingClientRect();
  const scale = Math.min(
    box.width / target.naturalWidth,
    box.height / target.naturalHeight,
  );
  const fromCenterX = Math.abs(event.clientX - (box.left + box.width / 2));
  const fromCenterY = Math.abs(event.clientY - (box.top + box.height / 2));

  return (
    fromCenterX > (target.naturalWidth * scale) / 2 ||
    fromCenterY > (target.naturalHeight * scale) / 2
  );
}

function NavButton({
  direction,
  onClick,
}: {
  direction: 'previous' | 'next';
  onClick: () => void;
}) {
  const isNext = direction === 'next';

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={isNext ? 'Next photo' : 'Previous photo'}
      className={`absolute top-1/2 z-10 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white backdrop-blur transition-colors hover:bg-white hover:text-black focus:outline-none focus-visible:ring-4 focus-visible:ring-white/30 ${
        isNext ? 'right-3 sm:right-6' : 'left-3 sm:left-6'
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
        <path d={isNext ? 'M9 5l7 7-7 7' : 'M15 5l-7 7 7 7'} />
      </svg>
    </button>
  );
}

export function isStillImage(item: GalleryItem) {
  return item.type === 'image' || Boolean(item.previewSrc);
}

export function formatTitle(value: string) {
  return value.replace(/[-_]+/g, ' ');
}

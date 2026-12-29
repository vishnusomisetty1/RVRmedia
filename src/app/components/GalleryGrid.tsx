'use client';

import Image from 'next/image';

import type { GalleryItem } from '@/lib/gallery';
import { formatTitle, Lightbox, useLightbox } from './Lightbox';

type GalleryGridProps = {
  items: GalleryItem[];
};

const DEFAULT_ASPECT_RATIO = 4 / 5;

function getAspectRatioValue(item: GalleryItem) {
  return item.width && item.height
    ? item.width / item.height
    : DEFAULT_ASPECT_RATIO;
}

/**
 * Lightroom-style justified rows, done in CSS: every card grows in
 * proportion to its own aspect ratio, so all photos on a row end up the same
 * height while keeping their shape. --row-h is the height a row aims for
 * before it is stretched to fill the width; the spacer at the end soaks up
 * the leftover space on the last row so it isn't blown up.
 */
export default function GalleryGrid({ items }: GalleryGridProps) {
  const { activeIndex, open, close, step } = useLightbox(items.length);

  return (
    <>
      <div className="gallery-justified flex flex-wrap gap-2 [--row-h:110px] sm:gap-3 sm:[--row-h:240px] lg:[--row-h:320px] 2xl:[--row-h:400px]">
        {items.map((item, index) => (
          <GalleryCard
            key={item.src}
            item={item}
            index={index}
            onOpen={() => open(index)}
          />
        ))}
        <div aria-hidden className="h-0 grow-[1000000] basis-0" />
      </div>

      {activeIndex !== null && items[activeIndex] ? (
        <Lightbox
          items={items}
          index={activeIndex}
          onClose={close}
          onStep={step}
        />
      ) : null}
    </>
  );
}

function GalleryCard({
  item,
  index,
  onOpen,
}: {
  item: GalleryItem;
  index: number;
  onOpen: () => void;
}) {
  const ratio = getAspectRatioValue(item);

  return (
    <article
      className="gallery-card group relative min-w-0 overflow-hidden rounded-lg"
      style={{
        flexGrow: ratio,
        flexBasis: `calc(var(--row-h) * ${ratio})`,
        aspectRatio: String(ratio),
      }}
    >
      <button
        type="button"
        onClick={onOpen}
        className="absolute inset-0 block w-full cursor-zoom-in overflow-hidden bg-black text-left focus:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-orchid/60"
        aria-label={`Open ${formatTitle(item.name)} preview`}
      >
        <div className="gallery-drift absolute inset-0">
          <GalleryMedia item={item} priority={index < 3} />
        </div>
      </button>
    </article>
  );
}

function GalleryMedia({
  item,
  priority = false,
}: {
  item: GalleryItem;
  priority?: boolean;
}) {
  const ratio = getAspectRatioValue(item);

  if (item.type === 'video') {
    return (
      <video
        src={item.src}
        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
        muted
        playsInline
        preload="metadata"
      />
    );
  }

  if (item.previewSrc || item.type === 'image') {
    return (
      <Image
        src={item.thumbSrc ?? item.previewSrc ?? item.src}
        unoptimized={item.unoptimized}
        alt={formatTitle(item.name)}
        fill
        priority={priority}
        // Rows stretch up to about 1.7x --row-h, and the drift and hover
        // effects enlarge photos a little more, so ask for enough pixels.
        sizes={`(min-width: 1536px) ${Math.round(ratio * 760)}px, (min-width: 1024px) ${Math.round(ratio * 620)}px, (min-width: 640px) ${Math.round(ratio * 465)}px, 100vw`}
        className="object-cover transition-transform duration-500 group-hover:scale-105"
      />
    );
  }

  return (
    <div className="flex h-full items-center justify-center bg-[radial-gradient(circle_at_top,#e88fd8,transparent_45%),linear-gradient(135deg,#1f1528,#6b2a60)] p-8 text-center text-white transition-transform duration-500 group-hover:scale-105">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-white/70">
          Sony RAW
        </p>
        <p className="mt-3 text-lg font-semibold">{formatTitle(item.name)}</p>
        <p className="mt-3 text-sm text-white/70">Preview not generated yet.</p>
      </div>
    </div>
  );
}

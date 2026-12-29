'use client';

import Image from 'next/image';
import { useMemo, useSyncExternalStore } from 'react';

import {
  formatTitle,
  Lightbox,
  useLightbox,
} from '@/app/components/Lightbox';
import type { GalleryItem } from '@/lib/gallery';
import { layoutCollage } from './collage-layout';

const NARROW_QUERY = '(max-width: 639px)';

function subscribe(onChange: () => void) {
  const list = window.matchMedia(NARROW_QUERY);
  list.addEventListener('change', onChange);
  return () => list.removeEventListener('change', onChange);
}

export default function Collage({ items }: { items: GalleryItem[] }) {
  const { activeIndex, open, close, step } = useLightbox(items.length);
  const narrow = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(NARROW_QUERY).matches,
    () => false,
  );
  const ratios = useMemo(
    () => items.map(({ width, height }) => (width ?? 3) / (height ?? 2)),
    [items],
  );
  const blocks = useMemo(() => layoutCollage(ratios, narrow), [ratios, narrow]);

  return (
    <>
      <div className="flex flex-col gap-2 sm:gap-3">
        {blocks.map((block) => (
          <div
            key={block.columns[0].photos[0]}
            className="flex gap-2 sm:gap-3"
            style={{ aspectRatio: block.ratio }}
          >
            {block.columns.map((column) => (
              <div
                key={column.photos[0]}
                className="flex min-w-0 basis-0 flex-col gap-2 sm:gap-3"
                // Shares add up to 1; flexbox leaves a gap when they total less.
                style={{ flexGrow: column.ratio / block.ratio }}
              >
                {column.photos.map((index) => (
                  <Tile
                    key={items[index].src}
                    item={items[index]}
                    grow={column.ratio / ratios[index]}
                    // The small version is 800px, too soft across half a page.
                    large={!narrow && column.ratio / block.ratio > 0.45}
                    priority={index < 3}
                    onOpen={() => open(index)}
                  />
                ))}
              </div>
            ))}
          </div>
        ))}
      </div>

      {activeIndex !== null && items[activeIndex] ? (
        <Lightbox
          items={items}
          index={activeIndex}
          onClose={close}
          onStep={step}
          downloadable
        />
      ) : null}
    </>
  );
}

function Tile({
  item,
  grow,
  large,
  priority,
  onOpen,
}: {
  item: GalleryItem;
  grow: number;
  large: boolean;
  priority: boolean;
  onOpen: () => void;
}) {
  const title = formatTitle(item.name);

  return (
    <div
      className="group relative min-h-0 basis-0 overflow-hidden rounded bg-surface"
      style={{ flexGrow: grow }}
    >
      <button
        type="button"
        onClick={onOpen}
        aria-label={`Open ${title}`}
        className="absolute inset-0 cursor-zoom-in focus:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-orchid"
      >
        <Image
          src={large ? item.src : (item.thumbSrc ?? item.src)}
          alt={title}
          fill
          unoptimized={item.unoptimized}
          priority={priority}
          className="object-cover transition-transform duration-700 group-hover:scale-[1.03] motion-reduce:transition-none"
        />
      </button>
      <a
        href={item.downloadSrc ?? item.src}
        download
        aria-label={`Download ${title}`}
        className="absolute bottom-2 right-2 flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur transition hover:bg-violet focus:outline-none focus-visible:opacity-100 focus-visible:ring-4 focus-visible:ring-orchid/40 lg:opacity-0 lg:group-hover:opacity-100"
      >
        <svg
          viewBox="0 0 24 24"
          className="h-5 w-5"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <path d="M12 4v11m0 0l-4.5-4.5M12 15l4.5-4.5M5 20h14" />
        </svg>
      </a>
    </div>
  );
}

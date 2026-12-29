import 'server-only';

import {
  DeleteObjectsCommand,
  GetObjectCommand,
  PutObjectCommand,
} from '@aws-sdk/client-s3';

import {
  getGalleryItems,
  type GalleryItem,
  type PortfolioCategoryId,
} from './gallery';
import { getBucket, getR2, isR2Configured } from './r2';

// Outside galleries/, so the bucket's 30-day delete rule never touches it.
//   portfolio/portfolio.json   what was added and hidden
//   portfolio/thumb/<file>     ~1800px grid images (1200px for the earliest)
//   portfolio/full/<file>      ~2048px viewer images
const INDEX_KEY = 'portfolio/portfolio.json';
const SAVE_ATTEMPTS = 5;

export type PortfolioPhoto = {
  file: string;
  name: string;
  category: PortfolioCategoryId;
  width: number;
  height: number;
  /** Photos uploaded together, so the site can spread them apart. */
  batch: string;
};

export type PortfolioIndex = {
  added: PortfolioPhoto[];
  /** The src of every photo taken off the site, built-in ones included. */
  hidden: string[];
};

export function portfolioKey(size: 'thumb' | 'full', file: string): string {
  return `portfolio/${size}/${file}`;
}

export function portfolioSrc(file: string): string {
  return `/photos/full/${file}`;
}

/** Every portfolio photo: the ones in the repo, then the uploaded ones. */
export async function getAllPortfolioItems(): Promise<{
  items: GalleryItem[];
  hidden: Set<string>;
}> {
  if (!isR2Configured()) {
    return { items: getGalleryItems(), hidden: new Set() };
  }

  const { index } = await readIndex();
  const uploaded = index.added.map(
    ({ file, name, category, width, height, batch }): GalleryItem => ({
      name,
      src: portfolioSrc(file),
      thumbSrc: `/photos/thumb/${file}`,
      unoptimized: true,
      type: 'image',
      category,
      width,
      height,
      shoot: batch,
    }),
  );

  return {
    items: [...getGalleryItems(), ...uploaded],
    hidden: new Set(index.hidden),
  };
}

/** What visitors see. */
export async function getPortfolioItems(): Promise<GalleryItem[]> {
  const { items, hidden } = await getAllPortfolioItems();
  return items.filter((item) => !hidden.has(item.src));
}

export async function addPortfolioPhotos(photos: PortfolioPhoto[]) {
  const files = new Set(photos.map(({ file }) => file));
  // Dropping any earlier copy first makes a retried request harmless.
  await changeIndex((index) => ({
    ...index,
    added: [...index.added.filter(({ file }) => !files.has(file)), ...photos],
  }));
}

export async function setPortfolioHidden(src: string, hide: boolean) {
  await changeIndex((index) => {
    const others = index.hidden.filter((hidden) => hidden !== src);
    return { ...index, hidden: hide ? [...others, src] : others };
  });
}

/** Permanently removes uploaded photos. Built-in ones can only be hidden. */
export async function deletePortfolioPhotos(files: string[]) {
  const gone = new Set(files);
  const sources = new Set(files.map(portfolioSrc));

  await changeIndex((index) => ({
    added: index.added.filter(({ file }) => !gone.has(file)),
    hidden: index.hidden.filter((src) => !sources.has(src)),
  }));
  await getR2().send(
    new DeleteObjectsCommand({
      Bucket: getBucket(),
      Delete: {
        Objects: files.flatMap((file) => [
          { Key: portfolioKey('thumb', file) },
          { Key: portfolioKey('full', file) },
        ]),
      },
    }),
  );
}

async function readIndex(): Promise<{ index: PortfolioIndex; etag?: string }> {
  try {
    const { Body, ETag } = await getR2().send(
      new GetObjectCommand({ Bucket: getBucket(), Key: INDEX_KEY }),
    );
    return { index: JSON.parse(await Body!.transformToString()), etag: ETag };
  } catch (error) {
    // Nothing uploaded yet. Any other failure must surface, or a blip would
    // publish a portfolio with photos missing.
    if (error instanceof Error && error.name === 'NoSuchKey') {
      return { index: { added: [], hidden: [] } };
    }
    throw error;
  }
}

/** Saves only if nobody else saved in between; otherwise tries again. */
async function changeIndex(change: (index: PortfolioIndex) => PortfolioIndex) {
  for (let attempt = 1; ; attempt += 1) {
    const { index, etag } = await readIndex();

    try {
      await getR2().send(
        new PutObjectCommand({
          Bucket: getBucket(),
          Key: INDEX_KEY,
          Body: JSON.stringify(change(index)),
          ContentType: 'application/json',
          ...(etag ? { IfMatch: etag } : { IfNoneMatch: '*' }),
        }),
      );
      return;
    } catch (error) {
      const conflict =
        error instanceof Error && error.name === 'PreconditionFailed';

      if (!conflict || attempt === SAVE_ATTEMPTS) {
        throw error;
      }
    }
  }
}

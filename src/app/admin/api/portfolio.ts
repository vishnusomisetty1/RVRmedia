import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';

import { signedPutUrl } from '@/lib/galleries';
import { PORTFOLIO_CATEGORIES } from '@/lib/gallery';
import {
  addPortfolioPhotos,
  deletePortfolioPhotos,
  portfolioKey,
  setPortfolioHidden,
  type PortfolioPhoto,
} from '@/lib/portfolio';

const FILE_NAME = /^[A-Za-z0-9_-]+\.jpg$/;
const MAX_PHOTOS = 300;

/** The portfolio- operations of /admin/api. The caller has checked the login. */
export async function handlePortfolio(body: Record<string, unknown>) {
  switch (body.op) {
    case 'portfolio-sign': {
      if (!isFile(body.file)) {
        return fail('Bad file name.');
      }
      const [full, thumb] = await Promise.all([
        signedPutUrl(portfolioKey('full', body.file)),
        signedPutUrl(portfolioKey('thumb', body.file)),
      ]);
      return NextResponse.json({ full, thumb });
    }

    case 'portfolio-add': {
      if (!isPhotoList(body.photos)) {
        return fail('Bad photos.');
      }
      await addPortfolioPhotos(
        body.photos.map(({ file, name, category, width, height, batch }) => ({
          file,
          name,
          category,
          width,
          height,
          batch,
        })),
      );
      break;
    }

    case 'portfolio-hide':
      if (
        typeof body.src !== 'string' ||
        !/^\/(gallery|photos)\//.test(body.src) ||
        body.src.length > 300 ||
        typeof body.hide !== 'boolean'
      ) {
        return fail('Bad photo.');
      }
      await setPortfolioHidden(body.src, body.hide);
      break;

    case 'portfolio-delete':
      if (
        !Array.isArray(body.files) ||
        body.files.length === 0 ||
        body.files.length > MAX_PHOTOS ||
        !body.files.every(isFile)
      ) {
        return fail('Bad file names.');
      }
      await deletePortfolioPhotos(body.files);
      break;

    default:
      return fail('Unknown request.');
  }

  // Both pages are prebuilt, so tell Next to rebuild them with the change.
  revalidatePath('/');
  revalidatePath('/portfolio');
  return NextResponse.json({ ok: true });
}

function isFile(value: unknown): value is string {
  return typeof value === 'string' && FILE_NAME.test(value);
}

function isPhotoList(value: unknown): value is PortfolioPhoto[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.length <= MAX_PHOTOS &&
    value.every(
      (photo) =>
        isFile(photo?.file) &&
        typeof photo.name === 'string' &&
        photo.name.length <= 200 &&
        typeof photo.batch === 'string' &&
        photo.batch.length <= 50 &&
        PORTFOLIO_CATEGORIES.some(({ id }) => id === photo.category) &&
        photo.width > 0 &&
        photo.height > 0,
    )
  );
}

function fail(error: string) {
  return NextResponse.json({ error }, { status: 400 });
}

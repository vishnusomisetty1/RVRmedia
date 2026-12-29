import type { PortfolioCategoryId } from '@/lib/gallery';
import type { PortfolioPhoto } from '@/lib/portfolio';
import { callAdmin } from '../api-client';
import {
  mapLimit,
  put,
  resize,
  totalSize,
  trackProgress,
  withRetry,
  type OnProgress,
} from '../upload-helpers';
import type { Crop } from './crop';

// Wide enough for the biggest grid photos on a high-resolution screen.
const THUMB_WIDTH = 1800;
const CONCURRENCY = 3;

/**
 * Adds photos to the public portfolio. Only resized copies are sent: they carry
 * no location or camera details, and the full-size originals stay private.
 */
export async function uploadToPortfolio(
  category: PortfolioCategoryId,
  files: File[],
  crops: ReadonlyMap<File, Crop>,
  onProgress: OnProgress,
): Promise<void> {
  const batch = crypto.randomUUID();
  const advance = trackProgress(totalSize(files), onProgress);
  const sent: string[] = [];

  try {
    const photos = await mapLimit(
      files,
      CONCURRENCY,
      async (original): Promise<PortfolioPhoto> => {
        const name =
          original.name
            .replace(/\.[^.]+$/, '')
            .replace(/[^A-Za-z0-9_-]+/g, '-')
            .slice(0, 100) || 'photo';
        // The random start keeps two photos with the same name apart.
        const file = `${crypto.randomUUID().slice(0, 8)}-${name}.jpg`;
        const { full, thumb, width, height } = await resize(
          original,
          THUMB_WIDTH,
          crops.get(original),
        );

        sent.push(file);
        await withRetry(async () => {
          const urls = await callAdmin<Record<'full' | 'thumb', string>>({
            op: 'portfolio-sign',
            file,
          });
          await Promise.all([put(urls.full, full), put(urls.thumb, thumb)]);
        });
        advance(original.size);
        return { file, name, category, width, height, batch };
      },
    );

    await withRetry(async () => {
      await callAdmin({ op: 'portfolio-add', photos });
    });
  } catch (error) {
    if (sent.length > 0) {
      await callAdmin({ op: 'portfolio-delete', files: sent }).catch(() => {});
    }
    throw error;
  }
}

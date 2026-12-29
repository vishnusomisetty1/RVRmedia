import type { Metadata } from 'next';

import { getStorageByGallery, listGalleries } from '@/lib/galleries';
import { isExpired, isR2Configured } from '@/lib/r2';
import AdminTabs from './AdminTabs';
import GalleryList from './GalleryList';
import GalleryUploader from './GalleryUploader';
import StorageBar from './StorageBar';

export const metadata: Metadata = {
  title: 'Admin',
  robots: { index: false, follow: false },
  alternates: { canonical: null },
};

// Always read the bucket fresh instead of freezing the list at build time.
export const dynamic = 'force-dynamic';

export default async function AdminPage() {
  if (!isR2Configured()) {
    return (
      <main className="min-h-screen bg-ink px-6 pt-28 text-cream">
        Photo storage is not connected. Add the R2 settings first.
      </main>
    );
  }

  const [metas, sizes] = await Promise.all([
    listGalleries(),
    getStorageByGallery(),
  ]);
  const totalBytes = [...sizes.values()].reduce((sum, size) => sum + size, 0);
  const galleries = metas.map((meta) => ({
    token: meta.token,
    title: meta.title,
    photoCount: meta.photos.length,
    bytes: sizes.get(meta.token) ?? 0,
    expiresAt: meta.expiresAt,
    expired: isExpired(meta),
    locked: Boolean(meta.passwordHash),
  }));

  return (
    <main className="min-h-screen bg-ink px-4 pb-20 pt-28 sm:px-6">
      <div className="mx-auto max-w-3xl">
        <AdminTabs current="/admin" />
        <h1 className="font-display text-4xl text-cream sm:text-5xl">
          Client galleries
        </h1>
        <StorageBar bytes={totalBytes} />
        <GalleryUploader />
        <GalleryList galleries={galleries} />
      </div>
    </main>
  );
}

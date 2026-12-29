import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { getMeta, signedUrl } from '@/lib/galleries';
import { isExpired, keys } from '@/lib/r2';
import GalleryEditor from './GalleryEditor';

export const metadata: Metadata = {
  title: 'Edit gallery',
  robots: { index: false, follow: false },
  alternates: { canonical: null },
};

type Props = { params: Promise<{ token: string }> };

export default async function EditGalleryPage({ params }: Props) {
  const { token } = await params;
  const gallery = await getMeta(token);

  if (!gallery || isExpired(gallery)) {
    notFound();
  }

  // Signed directly, because the public image links ask for the password.
  const photos = await Promise.all(
    gallery.photos.map(async (photo) => ({
      ...photo,
      thumbUrl: await signedUrl(keys.thumb(token, photo.file)),
    })),
  );

  return (
    <main className="min-h-screen bg-ink px-4 pb-20 pt-28 sm:px-6">
      <div className="mx-auto max-w-5xl">
        <Link
          href="/admin"
          className="text-sm font-semibold text-cream/70 hover:text-cream"
        >
          Back to all galleries
        </Link>
        <h1 className="mt-4 font-display text-4xl text-cream sm:text-5xl">
          Edit gallery
        </h1>
        <GalleryEditor
          token={token}
          savedTitle={gallery.title}
          hasPassword={Boolean(gallery.passwordHash)}
          photos={photos}
        />
      </div>
    </main>
  );
}

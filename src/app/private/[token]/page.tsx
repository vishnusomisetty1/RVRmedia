import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';

import { getMeta } from '@/lib/galleries';
import type { GalleryItem } from '@/lib/gallery';
import { isUnlocked } from '@/lib/gallery-password';
import { isExpired } from '@/lib/r2';
import { CONTACT_EMAIL } from '@/lib/site';
import Collage from './Collage';
import PasswordForm from './PasswordForm';

export const metadata: Metadata = {
  title: 'Your Gallery',
  description: 'A private client gallery from RVR Media.',
  robots: { index: false, follow: false },
  alternates: { canonical: null },
};

type Props = {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ wrong?: string }>;
};

export default async function ClientGalleryPage({
  params,
  searchParams,
}: Props) {
  const { token } = await params;
  const gallery = await getMeta(token);

  if (!gallery) {
    notFound();
  }

  if (isExpired(gallery)) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-ink px-6 text-center">
        <h1 className="font-display text-4xl text-cream">
          This gallery has expired
        </h1>
        <p className="mt-4 text-cream/70">
          Need your photos again? Email{' '}
          <a className="text-orchid underline" href={`mailto:${CONTACT_EMAIL}`}>
            {CONTACT_EMAIL}
          </a>
          .
        </p>
      </main>
    );
  }

  if (!isUnlocked(gallery, await cookies())) {
    const { wrong } = await searchParams;
    return <PasswordForm token={token} wrong={Boolean(wrong)} />;
  }

  const items = gallery.photos.map(({ file, width, height }): GalleryItem => {
    const src = `/private/${token}/i/${file}`;

    return {
      name: file.replace(/\.[^.]+$/, ''),
      type: 'image',
      src: `${src}?size=full`,
      thumbSrc: src,
      downloadSrc: `${src}?size=original`,
      unoptimized: true,
      width,
      height,
    };
  });
  const lastDay = new Date(gallery.expiresAt).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    timeZone: 'America/New_York',
  });

  return (
    <main className="min-h-screen bg-ink px-4 pb-20 pt-28 sm:px-6">
      <div className="mx-auto max-w-7xl">
        <header className="mb-10 flex flex-col items-center gap-6 text-center sm:flex-row sm:items-end sm:justify-between sm:text-left">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-orchid">
              Your gallery
            </p>
            <h1 className="mt-3 font-display text-4xl text-cream sm:text-5xl">
              {gallery.title}
            </h1>
            <p className="mt-3 text-sm text-cream/60">
              {items.length} photos, available until {lastDay}
            </p>
          </div>
          <a
            href={`/private/${token}/download`}
            download
            className="shrink-0 rounded-full bg-violet px-6 py-3 text-xs font-semibold uppercase tracking-[0.2em] text-cream transition-colors hover:bg-violet-dark"
          >
            Download all
          </a>
        </header>

        <Collage items={items} />
      </div>
    </main>
  );
}

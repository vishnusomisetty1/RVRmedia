import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { suggestPassword } from '@/lib/client-galleries/access';
import { requireStudioUser } from '@/lib/client-galleries/admin-auth';
import { getGallery } from '@/lib/client-galleries/store';

import { LightroomSync } from '../../LightroomImport';
import StudioBar from '../../StudioBar';
import DangerZone from './DangerZone';
import DetailsForm from './DetailsForm';
import PhotoManager from './PhotoManager';
import ShareCard from './ShareCard';
import Uploader from './Uploader';

export const metadata: Metadata = {
  title: 'Manage Gallery',
  robots: { index: false, follow: false },
};

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ id: string }> };

export default async function ManageGalleryPage({ params }: Props) {
  const { id } = await params;
  const user = await requireStudioUser(`/studio/galleries/${id}`);
  const gallery = await getGallery(id);
  if (!gallery) notFound();

  return (
    <main className="min-h-screen bg-ink pb-24 pt-40">
      <StudioBar user={user} active="galleries" />
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <Link
          href="/studio"
          className="text-xs font-semibold uppercase tracking-[0.25em] text-cream/50 transition-colors hover:text-orchid"
        >
          ← All galleries
        </Link>

        <header className="mb-10 mt-5 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-4xl font-normal text-cream md:text-6xl">
              {gallery.title}
            </h1>
            <p className="mt-3 text-cream/55">
              {gallery.clientName || 'No client set'} · {gallery.photos.length}{' '}
              photos{gallery.createdBy ? ` · created by ${gallery.createdBy}` : ''}
            </p>
          </div>
          <a
            href={`/galleries/${gallery.id}`}
            target="_blank"
            rel="noreferrer"
            className="text-xs font-semibold uppercase tracking-[0.25em] text-orchid underline-offset-4 hover:underline"
          >
            Open client view ↗
          </a>
        </header>

        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="space-y-8">
            <LightroomSync
              galleryId={gallery.id}
              lightroomUrl={gallery.lightroomUrl}
            />
            <Uploader galleryId={gallery.id} />
            <PhotoManager
              galleryId={gallery.id}
              photos={gallery.photos}
              coverFile={gallery.coverFile ?? gallery.photos[0]?.file}
            />
          </div>

          <div className="space-y-8">
            <ShareCard
              galleryId={gallery.id}
              suggestedPassword={suggestPassword()}
            />
            <DetailsForm gallery={gallery} />
            <DangerZone galleryId={gallery.id} title={gallery.title} />
          </div>
        </div>
      </div>
    </main>
  );
}

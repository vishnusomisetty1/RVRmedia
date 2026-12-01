import type { Metadata } from 'next';
import Link from 'next/link';

import { suggestPassword } from '@/lib/client-galleries/access';
import { requireStudioUser } from '@/lib/client-galleries/admin-auth';
import { listGalleries } from '@/lib/client-galleries/store';
import { storageMode } from '@/lib/client-galleries/storage';
import { coverPhoto } from '@/lib/client-galleries/types';

import CreateGalleryPanel from './CreateGalleryPanel';
import StudioBar from './StudioBar';

export const metadata: Metadata = {
  title: 'Client Galleries',
  robots: { index: false, follow: false },
};

export const dynamic = 'force-dynamic';

export default async function StudioGalleriesPage() {
  const user = await requireStudioUser('/studio');
  const galleries = await listGalleries();
  const localMode = storageMode() === 'local';

  return (
    <main className="min-h-screen bg-ink pb-24 pt-40">
      <StudioBar user={user} active="galleries" />
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <header className="mb-12">
          <p className="text-sm font-semibold uppercase tracking-[0.35em] text-orchid">
            Studio
          </p>
          <h1 className="mt-3 font-display text-5xl font-normal text-cream md:text-6xl">
            Client Galleries
          </h1>
          <p className="mt-4 max-w-xl leading-7 text-cream/60">
            One private gallery per event. Clients open the link, enter the
            password you give them, and see their photos as a collage.
          </p>
          {localMode ? (
            <p className="mt-5 inline-block rounded-md border border-orchid/30 bg-orchid/10 px-4 py-2 text-sm text-cream/80">
              Local mode: R2 is not configured, so photos are stored on this
              computer only.
            </p>
          ) : null}
        </header>

        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_380px]">
          <section aria-labelledby="existing">
            <h2
              id="existing"
              className="mb-5 text-xs font-semibold uppercase tracking-[0.3em] text-cream/50"
            >
              {galleries.length} {galleries.length === 1 ? 'gallery' : 'galleries'}
            </h2>

            {galleries.length === 0 ? (
              <div className="rounded-lg border border-dashed border-cream/15 p-10 text-center text-cream/50">
                No galleries yet. Create the first one.
              </div>
            ) : (
              <ul className="grid gap-5 sm:grid-cols-2">
                {galleries.map((gallery) => {
                  const cover = coverPhoto(gallery);
                  return (
                    <li key={gallery.id}>
                      <Link
                        href={`/studio/galleries/${gallery.id}`}
                        className="group block overflow-hidden rounded-lg border border-cream/10 bg-surface/60 transition-colors hover:border-orchid/50"
                      >
                        <div className="aspect-[3/2] overflow-hidden bg-cream/5">
                          {cover ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={`/studio/galleries/${gallery.id}/photo/${cover.file}`}
                              alt=""
                              className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]"
                            />
                          ) : (
                            <div className="flex h-full items-center justify-center text-xs uppercase tracking-[0.3em] text-cream/30">
                              No photos yet
                            </div>
                          )}
                        </div>
                        <div className="p-5">
                          <h3 className="font-display text-2xl text-cream">
                            {gallery.title}
                          </h3>
                          <p className="mt-1 text-sm text-cream/55">
                            {[gallery.clientName, formatDate(gallery.eventDate)]
                              .filter(Boolean)
                              .join(' · ') || 'No client set'}
                          </p>
                          <p className="mt-3 text-xs font-semibold uppercase tracking-[0.25em] text-orchid">
                            {gallery.photos.length} photos
                            {gallery.createdBy ? (
                              <span className="font-normal normal-case tracking-normal text-cream/40">
                                {' '}· by {gallery.createdBy}
                              </span>
                            ) : null}
                          </p>
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <aside>
            <CreateGalleryPanel suggestedPassword={suggestPassword()} />
          </aside>
        </div>
      </div>
    </main>
  );
}

function formatDate(value?: string) {
  if (!value) return '';
  return new Date(`${value}T12:00:00`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

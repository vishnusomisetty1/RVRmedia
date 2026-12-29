'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { formatSize } from '@/lib/format-size';
import { callAdmin } from './api-client';
import CopyLink from './CopyLink';

type Row = {
  token: string;
  title: string;
  photoCount: number;
  bytes: number;
  expiresAt: string;
  expired: boolean;
  locked: boolean;
};

export default function GalleryList({ galleries }: { galleries: Row[] }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [error, setError] = useState('');

  const remove = async (token: string) => {
    setDeleting(token);
    setError('');
    try {
      await callAdmin({ op: 'delete', token });
      setConfirming(null);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not delete it.');
    } finally {
      setDeleting(null);
    }
  };

  return (
    <section className="mt-14">
      <h2 className="font-display text-2xl text-cream">Your links</h2>
      {error ? (
        <p role="alert" className="mt-3 text-sm text-red-300">
          {error}
        </p>
      ) : null}
      {galleries.length === 0 ? (
        <p className="mt-3 text-sm text-cream/60">No galleries yet.</p>
      ) : (
        <ul className="mt-4 divide-y divide-cream/10 border-y border-cream/10">
          {galleries.map((gallery) => (
            <li
              key={gallery.token}
              className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <a
                  href={`/private/${gallery.token}`}
                  target="_blank"
                  className="break-words font-semibold text-cream hover:text-orchid"
                >
                  {gallery.title}
                </a>
                <p className="mt-1 text-sm text-cream/60">
                  {gallery.photoCount} photos, {formatSize(gallery.bytes)},{' '}
                  {gallery.expired ? 'expired' : 'open until'}{' '}
                  {new Date(gallery.expiresAt).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    timeZone: 'America/New_York',
                  })}
                  {gallery.locked ? ', password on' : ''}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {confirming === gallery.token ? (
                  <>
                    <button
                      type="button"
                      disabled={deleting !== null}
                      onClick={() => remove(gallery.token)}
                      className="rounded-full bg-red-700 px-4 py-2 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-60"
                    >
                      {deleting === gallery.token
                        ? 'Deleting...'
                        : 'Delete for good'}
                    </button>
                    <button
                      type="button"
                      disabled={deleting !== null}
                      onClick={() => setConfirming(null)}
                      className="px-3 py-2 text-xs font-semibold text-cream/70 hover:text-cream"
                    >
                      Keep
                    </button>
                  </>
                ) : (
                  <>
                    {gallery.expired ? null : (
                      <>
                        <CopyLink token={gallery.token} />
                        <Link
                          href={`/admin/${gallery.token}`}
                          className="px-3 py-2 text-xs font-semibold text-cream/70 hover:text-cream"
                        >
                          Edit
                        </Link>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => setConfirming(gallery.token)}
                      className="px-3 py-2 text-xs font-semibold text-cream/70 hover:text-cream"
                    >
                      Delete
                    </button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

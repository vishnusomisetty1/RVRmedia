'use client';

import { useTransition } from 'react';

import { deleteGalleryAction } from '../../actions';
import { Panel } from '../../ui';

export default function DangerZone({
  galleryId,
  title,
}: {
  galleryId: string;
  title: string;
}) {
  const [pending, startTransition] = useTransition();

  return (
    <Panel title="Delete gallery" className="border-wine/60">
      <p className="mb-4 text-sm leading-6 text-cream/50">
        Removes every photo in this gallery and turns off the client link.
        This cannot be undone.
      </p>
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (window.confirm(`Delete "${title}" and all of its photos?`)) {
            startTransition(() => deleteGalleryAction(galleryId));
          }
        }}
        className="rounded-full border border-wine px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.2em] text-cream/80 transition-colors hover:bg-wine disabled:opacity-50"
      >
        {pending ? 'Deleting…' : 'Delete gallery'}
      </button>
    </Panel>
  );
}

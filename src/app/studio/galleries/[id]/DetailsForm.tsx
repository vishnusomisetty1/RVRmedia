'use client';

import { useActionState } from 'react';

import type { ClientGallery } from '@/lib/client-galleries/types';

import { updateDetailsAction, type FormState } from '../../actions';
import { Field, Panel, ghostButton, inputClass } from '../../ui';

export default function DetailsForm({ gallery }: { gallery: ClientGallery }) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    updateDetailsAction.bind(null, gallery.id),
    {},
  );

  return (
    <Panel title="Details">
      <form action={action} className="space-y-4">
        <Field label="Event title">
          <input
            name="title"
            required
            maxLength={120}
            defaultValue={gallery.title}
            className={inputClass}
          />
        </Field>
        <Field label="Client name">
          <input
            name="clientName"
            maxLength={120}
            defaultValue={gallery.clientName}
            className={inputClass}
          />
        </Field>
        <Field label="Event date">
          <input
            name="eventDate"
            type="date"
            defaultValue={gallery.eventDate}
            className={inputClass}
          />
        </Field>
        <Field label="Full-res download link">
          <input
            name="downloadUrl"
            type="url"
            defaultValue={gallery.downloadUrl}
            placeholder="https://"
            className={inputClass}
          />
        </Field>
        <div className="flex items-center gap-4">
          <button type="submit" disabled={pending} className={ghostButton}>
            {pending ? 'Saving…' : 'Save'}
          </button>
          {state.error ? <p className="text-sm text-orchid">{state.error}</p> : null}
          {state.message ? (
            <p className="text-sm text-cream/60">{state.message}</p>
          ) : null}
        </div>
      </form>
    </Panel>
  );
}

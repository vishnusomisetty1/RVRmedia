'use client';

import { useActionState } from 'react';

import { createGalleryAction, type FormState } from './actions';
import { Field, Panel, inputClass, primaryButton } from './ui';

export default function NewGalleryForm({
  suggestedPassword,
  bare = false,
}: {
  suggestedPassword: string;
  /** Render without its own panel, when placed inside another one. */
  bare?: boolean;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    createGalleryAction,
    {},
  );

  const form = (
      <form action={action} className="space-y-5">
        <Field label="Event title">
          <input
            name="title"
            required
            maxLength={120}
            placeholder="Patel Wedding Reception"
            className={inputClass}
          />
        </Field>
        <Field label="Client name">
          <input
            name="clientName"
            maxLength={120}
            placeholder="Priya & Arjun"
            className={inputClass}
          />
        </Field>
        <Field label="Event date">
          <input name="eventDate" type="date" className={inputClass} />
        </Field>
        <Field
          label="Client password"
          hint="Send this to the client with the link. You can reset it later."
        >
          <input
            name="password"
            required
            minLength={6}
            maxLength={128}
            defaultValue={suggestedPassword}
            autoComplete="off"
            spellCheck={false}
            className={`${inputClass} font-mono tracking-wider`}
          />
        </Field>
        <Field
          label="Full-res download link"
          hint="Optional. A Drive or WeTransfer link shown to the client."
        >
          <input
            name="downloadUrl"
            type="url"
            placeholder="https://"
            className={inputClass}
          />
        </Field>

        {state.error ? (
          <p role="alert" className="text-sm text-orchid">
            {state.error}
          </p>
        ) : null}

        <button type="submit" disabled={pending} className={`${primaryButton} w-full`}>
          {pending ? 'Creating…' : 'Create gallery'}
        </button>
      </form>
  );

  return bare ? form : <Panel title="New gallery">{form}</Panel>;
}

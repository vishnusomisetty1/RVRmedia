'use client';

import { useActionState, useEffect, useState } from 'react';

import { resetPasswordAction, type FormState } from '../../actions';
import { Field, Panel, ghostButton, inputClass } from '../../ui';

export default function ShareCard({
  galleryId,
  suggestedPassword,
}: {
  galleryId: string;
  suggestedPassword: string;
}) {
  const [link, setLink] = useState(`/galleries/${galleryId}`);
  const [copied, setCopied] = useState<string | null>(null);
  const [state, action, pending] = useActionState<FormState, FormData>(
    resetPasswordAction.bind(null, galleryId),
    {},
  );

  useEffect(() => {
    setLink(`${window.location.origin}/galleries/${galleryId}`);
  }, [galleryId]);

  async function copy(label: string, value: string) {
    await navigator.clipboard.writeText(value);
    setCopied(label);
    setTimeout(() => setCopied(null), 1800);
  }

  const message = state.password
    ? `Your photos are ready! ${link}\nPassword: ${state.password}`
    : null;

  return (
    <Panel title="Share">
      <Field label="Client link">
        <div className="flex gap-2">
          <input readOnly value={link} className={`${inputClass} text-sm`} />
          <button
            type="button"
            onClick={() => copy('link', link)}
            className={ghostButton}
          >
            {copied === 'link' ? 'Copied' : 'Copy'}
          </button>
        </div>
      </Field>

      <p className="mt-4 text-sm leading-6 text-cream/50">
        Passwords are stored hashed, so they can&apos;t be shown again. If a
        client loses theirs, set a new one.
      </p>

      <form action={action} className="mt-5 space-y-3 border-t border-cream/10 pt-5">
        <Field label="New password">
          <input
            name="password"
            minLength={6}
            maxLength={128}
            defaultValue={suggestedPassword}
            autoComplete="off"
            spellCheck={false}
            className={`${inputClass} font-mono tracking-wider`}
          />
        </Field>
        <button type="submit" disabled={pending} className={ghostButton}>
          {pending ? 'Saving…' : 'Set password'}
        </button>
        {state.error ? <p className="text-sm text-orchid">{state.error}</p> : null}
        {message ? (
          <div className="rounded-md border border-orchid/30 bg-orchid/10 p-4 text-sm text-cream/85">
            <p>{state.message}</p>
            <p className="mt-2 font-mono">{state.password}</p>
            <button
              type="button"
              onClick={() => copy('message', message)}
              className="mt-3 text-xs font-semibold uppercase tracking-[0.2em] text-orchid hover:underline"
            >
              {copied === 'message' ? 'Copied' : 'Copy link + password'}
            </button>
          </div>
        ) : null}
      </form>
    </Panel>
  );
}

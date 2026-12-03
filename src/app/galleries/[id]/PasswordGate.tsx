'use client';

import { useActionState } from 'react';

import { unlockAction, type UnlockState } from './actions';

export default function PasswordGate({
  galleryId,
  title,
}: {
  galleryId: string;
  title: string;
}) {
  const [state, action, pending] = useActionState<UnlockState, FormData>(
    unlockAction.bind(null, galleryId),
    {},
  );

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-ink px-4 pb-16 pt-28">
      {/* Soft orchid light behind the card, no photo, so nothing leaks. */}
      <div
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-1/2 h-[560px] w-[560px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-violet/25 blur-[120px]"
      />

      <div className="rise-in relative w-full max-w-md text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.4em] text-orchid">
          Private Gallery
        </p>
        <h1 className="mt-4 font-display text-4xl font-normal leading-tight text-cream md:text-5xl">
          {title}
        </h1>
        <div className="mx-auto mt-6 h-px w-16 bg-cream/20" />
        <p className="mt-6 leading-7 text-cream/60">
          These photos are just for you. Enter the password we sent with your
          link to view them.
        </p>

        <form action={action} className="mt-8 space-y-4">
          <label htmlFor="gallery-password" className="sr-only">
            Gallery password
          </label>
          <input
            id="gallery-password"
            name="password"
            type="password"
            required
            autoFocus
            autoComplete="current-password"
            placeholder="Password"
            aria-invalid={Boolean(state.error)}
            aria-describedby={state.error ? 'gallery-password-error' : undefined}
            className="w-full rounded-full border border-cream/15 bg-surface/70 px-6 py-4 text-center text-lg tracking-wider text-cream placeholder:text-cream/30 focus:border-orchid focus:outline-none focus:ring-4 focus:ring-orchid/20"
          />
          <button
            type="submit"
            disabled={pending}
            className="w-full rounded-full bg-violet px-6 py-4 text-xs font-semibold uppercase tracking-[0.3em] text-cream transition-colors hover:bg-violet-dark disabled:opacity-60"
          >
            {pending ? 'Opening…' : 'View photos'}
          </button>
          {state.error ? (
            <p id="gallery-password-error" role="alert" className="text-sm text-orchid">
              {state.error}
            </p>
          ) : null}
        </form>
      </div>
    </main>
  );
}

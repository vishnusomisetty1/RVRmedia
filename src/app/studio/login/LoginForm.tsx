'use client';

import { useActionState } from 'react';

import { loginAction, type LoginState } from '../auth-actions';

const input =
  'w-full rounded-full border border-cream/15 bg-surface/70 px-6 py-4 text-cream placeholder:text-cream/30 focus:border-orchid focus:outline-none focus:ring-4 focus:ring-orchid/20';

export default function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(
    loginAction,
    {},
  );

  return (
    <form action={action} className="mt-8 space-y-4">
      <input type="hidden" name="next" value={next} />
      <label className="block">
        <span className="sr-only">Username</span>
        <input
          name="username"
          required
          autoFocus
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="Username"
          className={input}
        />
      </label>
      <label className="block">
        <span className="sr-only">Password</span>
        <input
          name="password"
          type="password"
          required
          autoComplete="current-password"
          placeholder="Password"
          aria-invalid={Boolean(state.error)}
          aria-describedby={state.error ? 'login-error' : undefined}
          className={input}
        />
      </label>
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-full bg-violet px-6 py-4 text-xs font-semibold uppercase tracking-[0.3em] text-cream transition-colors hover:bg-violet-dark disabled:opacity-60"
      >
        {pending ? 'Signing in…' : 'Sign in'}
      </button>
      {state.error ? (
        <p id="login-error" role="alert" className="text-center text-sm text-orchid">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}

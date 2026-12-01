'use client';

import { useActionState, useState, useTransition } from 'react';

import type { Role } from '@/lib/client-galleries/accounts';

import {
  addMemberAction,
  changeOwnPasswordAction,
  removeMemberAction,
  resetMemberPasswordAction,
  setMemberRoleAction,
  type TeamState,
} from '../team-actions';
import { Field, Panel, ghostButton, inputClass, primaryButton } from '../ui';

function Status({ state }: { state: TeamState }) {
  if (state.error) {
    return (
      <p role="alert" className="text-sm text-orchid">
        {state.error}
      </p>
    );
  }
  return state.message ? <p className="text-sm text-cream/60">{state.message}</p> : null;
}

export function AddMember() {
  const [state, action, pending] = useActionState<TeamState, FormData>(addMemberAction, {});

  return (
    <Panel title="Add a photographer">
      <form action={action} className="space-y-4">
        <Field label="Name">
          <input name="name" required maxLength={60} placeholder="Rishi" className={inputClass} />
        </Field>
        <Field label="Username" hint="What they type to sign in. Lowercase, no spaces.">
          <input
            name="username"
            required
            minLength={2}
            maxLength={32}
            pattern="[a-zA-Z0-9][a-zA-Z0-9._\-]{1,31}"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="rishi"
            className={inputClass}
          />
        </Field>
        <Field label="Password" hint="At least 8 characters. They can change it after signing in.">
          <input
            name="password"
            required
            minLength={8}
            autoComplete="new-password"
            className={inputClass}
          />
        </Field>
        <Field label="Role">
          <select name="role" defaultValue="photographer" className={inputClass}>
            <option value="photographer">Photographer: galleries only</option>
            <option value="owner">Owner: galleries + team</option>
          </select>
        </Field>
        <button type="submit" disabled={pending} className={`${primaryButton} w-full`}>
          {pending ? 'Adding…' : 'Add photographer'}
        </button>
        <Status state={state} />
      </form>
    </Panel>
  );
}

export function ChangeOwnPassword({ builtIn }: { builtIn: boolean }) {
  const [state, action, pending] = useActionState<TeamState, FormData>(
    changeOwnPasswordAction,
    {},
  );

  return (
    <Panel title="Your password">
      {builtIn ? (
        <p className="text-sm leading-6 text-cream/55">
          You&apos;re signed in with the owner login. Its password is the{' '}
          <code className="text-cream/80">ADMIN_PASSWORD</code> setting in Vercel.
          Change it there and redeploy.
        </p>
      ) : (
        <form action={action} className="space-y-4">
          <Field label="Current password">
            <input
              name="current"
              type="password"
              required
              autoComplete="current-password"
              className={inputClass}
            />
          </Field>
          <Field label="New password" hint="At least 8 characters.">
            <input
              name="password"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              className={inputClass}
            />
          </Field>
          <button type="submit" disabled={pending} className={ghostButton}>
            {pending ? 'Saving…' : 'Change password'}
          </button>
          <Status state={state} />
        </form>
      )}
    </Panel>
  );
}

export function MemberRow({
  username,
  name,
  role,
  isSelf,
  canManage,
}: {
  username: string;
  name: string;
  role: Role;
  isSelf: boolean;
  canManage: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [resetting, setResetting] = useState(false);
  const [state, resetAction, resetPending] = useActionState<TeamState, FormData>(
    resetMemberPasswordAction.bind(null, username),
    {},
  );
  const manage = canManage && !isSelf;

  return (
    <li className={`p-5 ${pending ? 'opacity-50' : ''}`}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="font-display text-xl text-cream">
            {name}
            {isSelf ? <span className="ml-2 text-sm text-cream/40">(you)</span> : null}
          </p>
          <p className="mt-1 text-sm text-cream/50">{username}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {manage ? (
            <>
              <select
                aria-label={`Role for ${name}`}
                value={role}
                disabled={pending}
                onChange={(e) =>
                  startTransition(() =>
                    setMemberRoleAction(username, e.target.value as Role),
                  )
                }
                className="rounded-full border border-cream/20 bg-ink px-3 py-2 text-xs uppercase tracking-[0.15em] text-cream/80"
              >
                <option value="photographer">Photographer</option>
                <option value="owner">Owner</option>
              </select>
              <button
                type="button"
                onClick={() => setResetting((v) => !v)}
                className={ghostButton}
              >
                Reset password
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={() => {
                  if (window.confirm(`Remove ${name}? They will be signed out at once.`)) {
                    startTransition(() => removeMemberAction(username));
                  }
                }}
                className="rounded-full border border-wine px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.2em] text-cream/80 transition-colors hover:bg-wine"
              >
                Remove
              </button>
            </>
          ) : (
            <span
              className={`rounded-full px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] ${
                role === 'owner' ? 'bg-violet text-cream' : 'border border-cream/20 text-cream/60'
              }`}
            >
              {role}
            </span>
          )}
        </div>
      </div>

      {manage && resetting ? (
        <form action={resetAction} className="mt-4 flex flex-wrap items-start gap-2">
          <input
            name="password"
            required
            minLength={8}
            autoComplete="new-password"
            placeholder="New password"
            aria-label={`New password for ${name}`}
            className={`${inputClass} max-w-xs`}
          />
          <button type="submit" disabled={resetPending} className={ghostButton}>
            {resetPending ? 'Saving…' : 'Set'}
          </button>
          <div className="w-full">
            <Status state={state} />
          </div>
        </form>
      ) : null}
    </li>
  );
}

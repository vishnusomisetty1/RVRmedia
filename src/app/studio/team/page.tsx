import type { Metadata } from 'next';

import { listAccounts } from '@/lib/client-galleries/accounts';
import { requireStudioUser } from '@/lib/client-galleries/admin-auth';

import StudioBar from '../StudioBar';
import { AddMember, ChangeOwnPassword, MemberRow } from './TeamForms';

export const metadata: Metadata = {
  title: 'Team',
  robots: { index: false, follow: false },
};

export const dynamic = 'force-dynamic';

export default async function TeamPage() {
  const user = await requireStudioUser('/studio/team');
  const accounts = await listAccounts();
  const isOwner = user.role === 'owner';

  return (
    <main className="min-h-screen bg-ink pb-24 pt-40">
      <StudioBar user={user} active="team" />
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <header className="mb-12">
          <p className="text-sm font-semibold uppercase tracking-[0.35em] text-orchid">
            Studio
          </p>
          <h1 className="mt-3 font-display text-5xl font-normal text-cream md:text-6xl">
            Team
          </h1>
          <p className="mt-4 max-w-xl leading-7 text-cream/60">
            {isOwner
              ? 'Give each photographer their own sign-in. Owners can also manage the team.'
              : 'Everyone who can sign in to the studio.'}
          </p>
        </header>

        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_380px]">
          <section aria-labelledby="members">
            <h2
              id="members"
              className="mb-5 text-xs font-semibold uppercase tracking-[0.3em] text-cream/50"
            >
              {accounts.length + 1} {accounts.length === 0 ? 'account' : 'accounts'}
            </h2>
            <ul className="divide-y divide-cream/10 rounded-lg border border-cream/10 bg-surface/60">
              <li className="flex items-center justify-between gap-4 p-5">
                <div>
                  <p className="font-display text-xl text-cream">Owner login</p>
                  <p className="mt-1 text-sm text-cream/50">
                    {isOwner ? `${process.env.ADMIN_USER} · ` : ''}set in the
                    site&apos;s environment variables, always works
                  </p>
                </div>
                <span className="rounded-full bg-violet px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-cream">
                  Owner
                </span>
              </li>
              {accounts.map((account) => (
                <MemberRow
                  key={account.username}
                  username={account.username}
                  name={account.name}
                  role={account.role}
                  isSelf={account.username === user.username}
                  canManage={isOwner}
                />
              ))}
            </ul>
          </section>

          <aside className="space-y-8">
            {isOwner ? <AddMember /> : null}
            <ChangeOwnPassword builtIn={user.builtIn} />
          </aside>
        </div>
      </div>
    </main>
  );
}

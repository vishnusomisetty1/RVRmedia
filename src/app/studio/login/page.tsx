import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { ownerLoginConfigured } from '@/lib/client-galleries/accounts';
import { getStudioUser, safeNext } from '@/lib/client-galleries/admin-auth';

import LoginForm from './LoginForm';

export const metadata: Metadata = {
  title: 'Photographer Sign In',
  robots: { index: false, follow: false },
};

export const dynamic = 'force-dynamic';

type Props = { searchParams: Promise<{ next?: string }> };

export default async function StudioLoginPage({ searchParams }: Props) {
  const next = safeNext((await searchParams).next);
  if (await getStudioUser()) redirect(next);

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-ink px-4 pb-16 pt-28">
      <div
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-1/2 h-[560px] w-[560px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-violet/20 blur-[120px]"
      />
      <div className="rise-in relative w-full max-w-sm">
        <div className="text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.4em] text-orchid">
            RVR Media Studio
          </p>
          <h1 className="mt-4 font-display text-5xl font-normal text-cream">
            Sign in
          </h1>
          <div className="mx-auto mt-6 h-px w-16 bg-cream/20" />
          <p className="mt-6 text-sm leading-6 text-cream/55">
            For RVR photographers. Create galleries and send them to clients.
          </p>
        </div>

        {ownerLoginConfigured() ? (
          <LoginForm next={next} />
        ) : (
          <p className="mt-8 rounded-md border border-orchid/30 bg-orchid/10 p-4 text-center text-sm leading-6 text-cream/80">
            Sign-in isn&apos;t set up yet. Add <code>ADMIN_USER</code> and{' '}
            <code>ADMIN_PASSWORD</code> to the site&apos;s environment variables
            to create the owner login.
          </p>
        )}
      </div>
    </main>
  );
}

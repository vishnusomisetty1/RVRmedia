import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { getStudioUser, safeNext } from '@/lib/client-galleries/admin-auth';
import { missingSetup } from '@/lib/client-galleries/setup';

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
  const missing = missingSetup();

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

        {missing.length === 0 ? (
          <LoginForm next={next} />
        ) : (
          <div className="mt-8 rounded-md border border-orchid/30 bg-orchid/10 p-5 text-sm leading-6 text-cream/80">
            <p className="font-semibold text-cream">
              The studio isn&apos;t set up on this site yet.
            </p>
            <p className="mt-2 text-cream/65">
              Add these in Vercel (Project → Settings → Environment Variables),
              then redeploy:
            </p>
            <ul className="mt-3 list-disc space-y-1.5 pl-5">
              {missing.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </main>
  );
}

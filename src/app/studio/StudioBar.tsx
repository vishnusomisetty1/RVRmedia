import Link from 'next/link';

import { logoutAction } from './auth-actions';

/** The admin strip under the site nav: back to galleries, and sign out. */
export default function StudioBar() {
  return (
    <div className="fixed inset-x-0 top-16 z-40 border-b border-cream/10 bg-surface/90 backdrop-blur-md">
      <div className="mx-auto flex h-12 max-w-6xl items-center justify-between gap-4 px-4 text-[11px] font-semibold uppercase tracking-[0.25em] sm:px-6 lg:px-8">
        <nav className="flex items-center gap-6">
          <span className="text-orchid">Studio</span>
          <Link href="/studio" className="text-cream transition-colors hover:text-orchid">
            Galleries
          </Link>
        </nav>
        <form action={logoutAction}>
          <button
            type="submit"
            className="rounded-full border border-cream/20 px-3 py-1.5 text-cream/70 transition-colors hover:border-orchid hover:text-cream"
          >
            Sign out
          </button>
        </form>
      </div>
    </div>
  );
}

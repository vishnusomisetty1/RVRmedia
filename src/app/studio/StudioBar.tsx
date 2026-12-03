import Link from 'next/link';

import type { StudioUser } from '@/lib/client-galleries/accounts';

import { logoutAction } from './auth-actions';

/** The photographer's strip under the site nav: sections, who, sign out. */
export default function StudioBar({
  user,
  active,
}: {
  user: StudioUser;
  active: 'galleries' | 'team';
}) {
  const link = (key: typeof active, href: string, label: string) => (
    <Link
      href={href}
      aria-current={active === key ? 'page' : undefined}
      className={`transition-colors hover:text-orchid ${
        active === key ? 'text-cream' : 'text-cream/50'
      }`}
    >
      {label}
    </Link>
  );

  return (
    <div className="fixed inset-x-0 top-16 z-40 border-b border-cream/10 bg-surface/90 backdrop-blur-md">
      <div className="mx-auto flex h-12 max-w-6xl items-center justify-between gap-4 px-4 text-[11px] font-semibold uppercase tracking-[0.25em] sm:px-6 lg:px-8">
        <nav className="flex items-center gap-6">
          <span className="hidden text-orchid sm:inline">Studio</span>
          {link('galleries', '/studio', 'Galleries')}
          {link('team', '/studio/team', 'Team')}
        </nav>
        <div className="flex items-center gap-4">
          <span className="hidden normal-case tracking-normal text-cream/50 sm:inline">
            {user.name}
            {user.role === 'owner' ? ' · owner' : ''}
          </span>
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
    </div>
  );
}

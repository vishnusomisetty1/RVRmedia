import Link from 'next/link';

const TABS = [
  { href: '/admin', label: 'Client galleries' },
  { href: '/admin/portfolio', label: 'Portfolio' },
];

export default function AdminTabs({ current }: { current: string }) {
  return (
    <nav aria-label="Admin" className="mb-10 flex gap-6 border-b border-cream/10">
      {TABS.map(({ href, label }) => (
        <Link
          key={href}
          href={href}
          aria-current={href === current ? 'page' : undefined}
          className={`-mb-px border-b-2 pb-3 text-sm font-semibold transition-colors ${
            href === current
              ? 'border-orchid text-cream'
              : 'border-transparent text-cream/60 hover:text-cream'
          }`}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}

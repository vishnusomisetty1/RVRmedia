import type { Metadata } from 'next';

import { PORTFOLIO_CATEGORIES } from '@/lib/gallery';
import { getAllPortfolioItems } from '@/lib/portfolio';
import { isR2Configured } from '@/lib/r2';
import AdminTabs from '../AdminTabs';
import PortfolioManager from './PortfolioManager';

export const metadata: Metadata = {
  title: 'Edit portfolio',
  robots: { index: false, follow: false },
  alternates: { canonical: null },
};

// Always read the bucket fresh instead of freezing the list at build time.
export const dynamic = 'force-dynamic';

export default async function AdminPortfolioPage() {
  if (!isR2Configured()) {
    return (
      <main className="min-h-screen bg-ink px-6 pt-28 text-cream">
        Photo storage is not connected. Add the R2 settings first.
      </main>
    );
  }

  const { items, hidden } = await getAllPortfolioItems();

  return (
    <main className="min-h-screen bg-ink px-4 pb-20 pt-28 sm:px-6">
      <div className="mx-auto max-w-5xl">
        <AdminTabs current="/admin/portfolio" />
        <h1 className="font-display text-4xl text-cream sm:text-5xl">
          Portfolio
        </h1>
        <PortfolioManager
          categories={PORTFOLIO_CATEGORIES.map(({ id, title }) => ({
            id,
            title,
          }))}
          photos={items.map((item) => ({ item, hidden: hidden.has(item.src) }))}
        />
      </div>
    </main>
  );
}

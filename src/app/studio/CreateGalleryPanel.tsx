'use client';

import { useState } from 'react';

import { LightroomCreateForm } from './LightroomImport';
import NewGalleryForm from './NewGalleryForm';
import { Panel } from './ui';

const TABS = [
  { key: 'lightroom', label: 'From Lightroom' },
  { key: 'upload', label: 'Upload files' },
] as const;

export default function CreateGalleryPanel({
  suggestedPassword,
}: {
  suggestedPassword: string;
}) {
  const [tab, setTab] = useState<(typeof TABS)[number]['key']>('lightroom');

  return (
    <Panel title="New gallery">
      <div role="tablist" className="mb-6 flex rounded-full border border-cream/15 p-1">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={`flex-1 rounded-full px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.2em] transition-colors ${
              tab === t.key ? 'bg-violet text-cream' : 'text-cream/55 hover:text-cream'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'lightroom' ? (
        <LightroomCreateForm suggestedPassword={suggestedPassword} />
      ) : (
        <NewGalleryForm suggestedPassword={suggestedPassword} bare />
      )}
    </Panel>
  );
}

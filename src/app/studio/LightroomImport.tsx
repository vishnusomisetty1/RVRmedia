'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import {
  createFromLightroomAction,
  importLightroomBatchAction,
  planLightroomSyncAction,
  type BatchResult,
  type ImportPlan,
} from './lightroom-actions';
import { Field, Panel, ghostButton, inputClass, primaryButton } from './ui';

const BATCH = 6;

type Progress = {
  phase: 'reading' | 'importing' | 'done';
  total: number;
  done: number;
  skipped: number;
  albumTitle?: string;
  failed: BatchResult['failed'];
};

/** Runs an import plan batch by batch, reporting progress as it goes. */
function useLightroomImport() {
  const router = useRouter();
  const [progress, setProgress] = useState<Progress | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(getPlan: () => Promise<ImportPlan>): Promise<string | null> {
    setError(null);
    setProgress({ phase: 'reading', total: 0, done: 0, skipped: 0, failed: [] });

    let plan: ImportPlan;
    try {
      plan = await getPlan();
    } catch {
      plan = { error: 'Something went wrong talking to the server.' };
    }
    if ('error' in plan) {
      setProgress(null);
      setError(plan.error);
      return null;
    }

    const { galleryId, spaceId, assets, skipped, albumTitle } = plan;
    const failed: BatchResult['failed'] = [];
    let done = 0;
    setProgress({ phase: 'importing', total: assets.length, done, skipped, albumTitle, failed });

    for (let i = 0; i < assets.length; i += BATCH) {
      const chunk = assets.slice(i, i + BATCH);
      try {
        const result = await importLightroomBatchAction(galleryId, spaceId, chunk);
        failed.push(...result.failed);
      } catch {
        failed.push(...chunk.map((a) => ({ fileName: a.fileName, error: 'Server error' })));
      }
      done += chunk.length;
      setProgress({ phase: 'importing', total: assets.length, done, skipped, albumTitle, failed: [...failed] });
      if ((i / BATCH) % 5 === 4) router.refresh();
    }

    setProgress({ phase: 'done', total: assets.length, done, skipped, albumTitle, failed });
    router.refresh();
    return galleryId;
  }

  return { run, progress, error, busy: progress !== null && progress.phase !== 'done' };
}

function ProgressView({ progress }: { progress: Progress }) {
  const ok = progress.done - progress.failed.length;
  const ratio = progress.total ? progress.done / progress.total : 0;

  return (
    <div className="mt-5" aria-live="polite">
      <div className="mb-2 flex justify-between gap-4 text-xs font-semibold uppercase tracking-[0.2em] text-cream/60">
        <span>
          {progress.phase === 'reading'
            ? 'Reading album…'
            : progress.phase === 'importing'
              ? 'Copying from Lightroom'
              : 'Finished'}
        </span>
        {progress.phase !== 'reading' ? (
          <span className="tabular-nums">
            {ok} / {progress.total}
          </span>
        ) : null}
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-cream/10">
        <div
          className={`h-full rounded-full bg-orchid transition-[width] duration-300 ${
            progress.phase === 'reading' ? 'w-1/4 animate-pulse' : ''
          }`}
          style={progress.phase === 'reading' ? undefined : { width: `${ratio * 100}%` }}
        />
      </div>
      {progress.phase === 'done' ? (
        <p className="mt-3 text-sm text-cream/60">
          {progress.total === 0
            ? `Already up to date${progress.skipped ? ` (${progress.skipped} photos)` : ''}.`
            : `Imported ${ok} photo${ok === 1 ? '' : 's'}${
                progress.skipped ? `, ${progress.skipped} already here` : ''
              }.`}
        </p>
      ) : null}
      {progress.failed.length > 0 ? (
        <ul className="mt-3 max-h-32 space-y-1 overflow-auto text-sm text-orchid">
          {progress.failed.map((f, i) => (
            <li key={i}>
              {f.fileName}: {f.error}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

const linkHint =
  'In Lightroom: Share & Invite → set Link Access to "Anyone can view" → copy the link.';

/** Index page: Lightroom link + client password → a finished gallery. */
export function LightroomCreateForm({ suggestedPassword }: { suggestedPassword: string }) {
  const router = useRouter();
  const { run, progress, error, busy } = useLightroomImport();

  return (
    <form
      className="space-y-5"
      onSubmit={async (event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        const id = await run(() => createFromLightroomAction(formData));
        if (id) router.push(`/studio/galleries/${id}`);
      }}
    >
      <Field label="Lightroom album link" hint={linkHint}>
        <input
          name="lightroomUrl"
          type="url"
          required
          placeholder="https://lightroom.adobe.com/shares/…"
          className={inputClass}
        />
      </Field>
      <Field
        label="Client password"
        hint="Clients enter this to see the photos. Send it with the gallery link."
      >
        <input
          name="password"
          required
          minLength={6}
          maxLength={128}
          defaultValue={suggestedPassword}
          autoComplete="off"
          spellCheck={false}
          className={`${inputClass} font-mono tracking-wider`}
        />
      </Field>
      <Field label="Gallery title" hint="Leave blank to use the Lightroom album name.">
        <input name="title" maxLength={120} className={inputClass} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
        <Field label="Client name">
          <input name="clientName" maxLength={120} className={inputClass} />
        </Field>
        <Field label="Event date">
          <input name="eventDate" type="date" className={inputClass} />
        </Field>
      </div>

      {error ? (
        <p role="alert" className="text-sm text-orchid">
          {error}
        </p>
      ) : null}

      <button type="submit" disabled={busy} className={`${primaryButton} w-full`}>
        {busy ? 'Importing…' : 'Create gallery from Lightroom'}
      </button>
      {progress ? <ProgressView progress={progress} /> : null}
    </form>
  );
}

/** Manage page: pull in photos added to the Lightroom album since. */
export function LightroomSync({
  galleryId,
  lightroomUrl,
}: {
  galleryId: string;
  lightroomUrl?: string;
}) {
  const { run, progress, error, busy } = useLightroomImport();
  const [link, setLink] = useState(lightroomUrl ?? '');

  return (
    <Panel title="Lightroom">
      <form
        className="space-y-3"
        onSubmit={async (event) => {
          event.preventDefault();
          await run(() => planLightroomSyncAction(galleryId, link));
        }}
      >
        <Field
          label="Album link"
          hint={
            lightroomUrl
              ? 'Imports only photos not already in this gallery.'
              : linkHint
          }
        >
          <input
            type="url"
            required
            value={link}
            onChange={(e) => setLink(e.target.value)}
            placeholder="https://lightroom.adobe.com/shares/…"
            className={`${inputClass} text-sm`}
          />
        </Field>
        <button type="submit" disabled={busy} className={ghostButton}>
          {busy ? 'Importing…' : lightroomUrl ? 'Sync new photos' : 'Import album'}
        </button>
        {error ? <p className="text-sm text-orchid">{error}</p> : null}
        {progress ? <ProgressView progress={progress} /> : null}
      </form>
    </Panel>
  );
}

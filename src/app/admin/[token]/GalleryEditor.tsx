'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

import type { GalleryPhoto } from '@/lib/r2';
import CopyLink from '../CopyLink';
import PasswordField from '../PasswordField';
import PhotoPicker from '../PhotoPicker';
import { updateGallery } from '../upload-gallery';
import UploadProgress from '../UploadProgress';

type Status =
  | { step: 'idle' }
  | { step: 'saving'; fraction: number }
  | { step: 'saved' }
  | { step: 'failed'; message: string };

export default function GalleryEditor({
  token,
  savedTitle,
  hasPassword,
  photos,
}: {
  token: string;
  savedTitle: string;
  hasPassword: boolean;
  photos: (GalleryPhoto & { thumbUrl: string })[];
}) {
  const router = useRouter();
  const [title, setTitle] = useState(savedTitle);
  const [password, setPassword] = useState('');
  const [unprotect, setUnprotect] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [removed, setRemoved] = useState<ReadonlySet<string>>(new Set());
  const [status, setStatus] = useState<Status>({ step: 'idle' });

  const saving = status.step === 'saving';
  const removedCount = photos.filter(({ file }) => removed.has(file)).length;
  const isEmpty = photos.length - removedCount + files.length === 0;
  const changed =
    title.trim() !== savedTitle ||
    password.trim() !== '' ||
    unprotect ||
    files.length > 0 ||
    removedCount > 0;

  const toggle = (file: string) => {
    const next = new Set(removed);
    if (!next.delete(file)) {
      next.add(file);
    }
    setRemoved(next);
    setStatus({ step: 'idle' });
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setStatus({ step: 'saving', fraction: 0 });

    try {
      await updateGallery(
        {
          token,
          title: title.trim(),
          password: unprotect ? '' : password.trim() || undefined,
          photos: photos.map(({ file, width, height }) => ({
            file,
            width,
            height,
          })),
          removed,
          files,
        },
        (fraction) => setStatus({ step: 'saving', fraction }),
      );
      setFiles([]);
      setPassword('');
      setUnprotect(false);
      setStatus({ step: 'saved' });
      router.refresh();
    } catch (cause) {
      setStatus({
        step: 'failed',
        message: cause instanceof Error ? cause.message : 'Could not save.',
      });
    }
  };

  return (
    <form onSubmit={save} className="mt-8">
      <div className="rounded-lg border border-cream/10 bg-surface p-5 sm:p-7">
        <label
          htmlFor="gallery-title"
          className="block text-sm font-semibold text-cream"
        >
          Client or event name
        </label>
        <input
          id="gallery-title"
          value={title}
          onChange={(event) => {
            setTitle(event.target.value);
            setStatus({ step: 'idle' });
          }}
          disabled={saving}
          required
          maxLength={120}
          className="mt-2 w-full rounded-lg border border-cream/20 bg-ink px-4 py-3 text-cream focus:border-orchid focus:outline-none"
        />

        <PasswordField
          label={hasPassword ? 'New password' : 'Password (optional)'}
          hint={
            hasPassword
              ? 'This gallery has a password. Leave this empty to keep it.'
              : 'Write it down. It cannot be looked up later, only changed.'
          }
          value={password}
          onChange={(value) => {
            setPassword(value);
            setStatus({ step: 'idle' });
          }}
          disabled={saving || unprotect}
        />
        {hasPassword ? (
          <label className="mt-3 flex items-center gap-2 text-sm text-cream">
            <input
              type="checkbox"
              checked={unprotect}
              onChange={(event) => {
                setUnprotect(event.target.checked);
                setPassword('');
                setStatus({ step: 'idle' });
              }}
              disabled={saving}
              className="h-4 w-4 accent-orchid"
            />
            Turn the password off
          </label>
        ) : null}

        <PhotoPicker
          files={files}
          onChange={(chosen) => {
            setFiles(chosen);
            setStatus({ step: 'idle' });
          }}
          disabled={saving}
          prompt="Drop more photos here, or click to choose"
        />

        {saving ? (
          <UploadProgress fraction={status.fraction} />
        ) : (
          <div className="mt-5 flex flex-wrap items-center gap-4">
            <button
              type="submit"
              disabled={!changed || isEmpty || !title.trim()}
              className="rounded-full bg-violet px-6 py-3 text-sm font-semibold text-cream transition-colors hover:bg-violet-dark disabled:cursor-not-allowed disabled:opacity-50"
            >
              Save changes
            </button>
            {status.step === 'saved' ? (
              <span role="status" className="flex items-center gap-4 text-cream">
                Saved. The link is the same.
                <CopyLink token={token} />
              </span>
            ) : removedCount > 0 ? (
              <span className="text-sm text-cream/70">
                {isEmpty
                  ? 'Keep at least one photo, or delete the gallery instead.'
                  : `${removedCount} will be removed for good when you save.`}
              </span>
            ) : null}
          </div>
        )}

        {status.step === 'failed' ? (
          <p role="alert" className="mt-4 text-sm text-red-300">
            {status.message}
          </p>
        ) : null}
      </div>

      <h2 className="mt-12 font-display text-2xl text-cream">
        {photos.length} photos
      </h2>
      <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
        {photos.map(({ file, thumbUrl }) => {
          const isRemoved = removed.has(file);

          return (
            <li key={file}>
              {/* Already resized on R2, so next/image has nothing to add. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={thumbUrl}
                alt={file}
                loading="lazy"
                className={`aspect-square w-full rounded bg-surface object-cover ${
                  isRemoved ? 'opacity-25' : ''
                }`}
              />
              <div className="mt-1 flex items-center justify-between gap-2">
                <span className="truncate text-xs text-cream/60">{file}</span>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => toggle(file)}
                  aria-label={`${isRemoved ? 'Keep' : 'Remove'} ${file}`}
                  className={`shrink-0 py-1 text-xs font-semibold ${
                    isRemoved
                      ? 'text-orchid hover:text-cream'
                      : 'text-cream/70 hover:text-cream'
                  }`}
                >
                  {isRemoved ? 'Undo' : 'Remove'}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </form>
  );
}

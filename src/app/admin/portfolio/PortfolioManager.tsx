'use client';

import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

import { formatTitle } from '@/app/components/Lightbox';
import type { GalleryItem, PortfolioCategoryId } from '@/lib/gallery';
import { callAdmin } from '../api-client';
import PhotoPicker from '../PhotoPicker';
import UploadProgress from '../UploadProgress';
import type { Crop } from './crop';
import CropPreviews from './CropPreviews';
import { uploadToPortfolio } from './upload-portfolio';

type Photo = { item: GalleryItem; hidden: boolean };

type Status =
  | { step: 'idle' }
  | { step: 'uploading'; fraction: number }
  | { step: 'done'; message: string }
  | { step: 'failed'; message: string };

export default function PortfolioManager({
  categories,
  photos,
}: {
  categories: { id: PortfolioCategoryId; title: string }[];
  photos: Photo[];
}) {
  const router = useRouter();
  const [category, setCategory] = useState(categories[0].id);
  const [files, setFiles] = useState<File[]>([]);
  const [crops, setCrops] = useState<ReadonlyMap<File, Crop>>(new Map());
  const [status, setStatus] = useState<Status>({ step: 'idle' });
  const [busySrc, setBusySrc] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [error, setError] = useState('');

  const uploading = status.step === 'uploading';
  const { title } = categories.find(({ id }) => id === category)!;
  const inCategory = photos.filter(({ item }) => item.category === category);
  const shown = inCategory.filter(({ hidden }) => !hidden);
  const hidden = inCategory.filter((photo) => photo.hidden);

  const upload = async (event: FormEvent) => {
    event.preventDefault();
    setStatus({ step: 'uploading', fraction: 0 });

    try {
      await uploadToPortfolio(category, files, crops, (fraction) =>
        setStatus({ step: 'uploading', fraction }),
      );
      setStatus({
        step: 'done',
        message: `${files.length} added to ${title}. They are on the site now.`,
      });
      setFiles([]);
      router.refresh();
    } catch (cause) {
      setStatus({
        step: 'failed',
        message: cause instanceof Error ? cause.message : 'The upload failed.',
      });
    }
  };

  const change = async (src: string, body: Record<string, unknown>) => {
    setBusySrc(src);
    setError('');
    try {
      await callAdmin(body);
      setConfirming(null);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'That did not work.');
    } finally {
      setBusySrc(null);
    }
  };

  return (
    <>
      <fieldset disabled={uploading} className="mt-8">
        <legend className="text-sm font-semibold text-cream">Category</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {categories.map(({ id, title: name }) => (
            <label
              key={id}
              className={`cursor-pointer rounded-full border px-4 py-2 text-sm font-semibold transition-colors focus-within:ring-4 focus-within:ring-orchid/40 ${
                id === category
                  ? 'border-violet bg-violet text-cream'
                  : 'border-cream/25 text-cream/80 hover:border-cream/60'
              }`}
            >
              <input
                type="radio"
                name="category"
                value={id}
                checked={id === category}
                onChange={() => {
                  setCategory(id);
                  setStatus({ step: 'idle' });
                  setConfirming(null);
                }}
                className="sr-only"
              />
              {name}
            </label>
          ))}
        </div>
      </fieldset>

      <form
        onSubmit={upload}
        className="mt-6 rounded-lg border border-cream/10 bg-surface p-5 pt-0 sm:p-7 sm:pt-2"
      >
        <PhotoPicker
          files={files}
          onChange={(chosen) => {
            setFiles(chosen);
            setCrops(new Map());
            setStatus({ step: 'idle' });
          }}
          disabled={uploading}
          prompt={`Drop ${title} photos here, or click to choose`}
        />
        <CropPreviews
          files={files}
          crops={crops}
          onChange={setCrops}
          disabled={uploading}
        />

        {uploading ? (
          <UploadProgress fraction={status.fraction} />
        ) : (
          <button
            type="submit"
            disabled={files.length === 0}
            className="mt-5 rounded-full bg-violet px-6 py-3 text-sm font-semibold text-cream transition-colors hover:bg-violet-dark disabled:cursor-not-allowed disabled:opacity-50"
          >
            Add to {title}
          </button>
        )}

        {status.step === 'done' ? (
          <p role="status" className="mt-4 text-cream">
            {status.message}
          </p>
        ) : null}
        {status.step === 'failed' ? (
          <p role="alert" className="mt-4 text-sm text-red-300">
            {status.message}
          </p>
        ) : null}
      </form>

      {error ? (
        <p role="alert" className="mt-6 text-sm text-red-300">
          {error}
        </p>
      ) : null}

      <h2 className="mt-12 font-display text-2xl text-cream">
        On the site ({shown.length})
      </h2>
      <PhotoGrid photos={shown}>
        {({ src }) => (
          <Action
            disabled={busySrc !== null}
            onClick={() => change(src, { op: 'portfolio-hide', src, hide: true })}
          >
            {busySrc === src ? 'Removing...' : 'Remove'}
          </Action>
        )}
      </PhotoGrid>

      {hidden.length > 0 ? (
        <>
          <h2 className="mt-12 font-display text-2xl text-cream">
            Removed ({hidden.length})
          </h2>
          <p className="mt-2 text-sm text-cream/60">
            Visitors cannot see these. You can put them back any time.
          </p>
          <PhotoGrid photos={hidden}>
            {({ src }) =>
              confirming === src ? (
                <>
                  <Action
                    danger
                    disabled={busySrc !== null}
                    onClick={() =>
                      change(src, {
                        op: 'portfolio-delete',
                        files: [src.split('/').pop()],
                      })
                    }
                  >
                    {busySrc === src ? 'Deleting...' : 'Delete for good'}
                  </Action>
                  <Action
                    disabled={busySrc !== null}
                    onClick={() => setConfirming(null)}
                  >
                    Keep
                  </Action>
                </>
              ) : (
                <>
                  <Action
                    disabled={busySrc !== null}
                    onClick={() =>
                      change(src, { op: 'portfolio-hide', src, hide: false })
                    }
                  >
                    {busySrc === src ? 'Restoring...' : 'Put back'}
                  </Action>
                  {/* Photos that ship with the site's code can only be hidden. */}
                  {src.startsWith('/photos/') ? (
                    <Action
                      disabled={busySrc !== null}
                      onClick={() => setConfirming(src)}
                    >
                      Delete
                    </Action>
                  ) : null}
                </>
              )
            }
          </PhotoGrid>
        </>
      ) : null}
    </>
  );
}

function PhotoGrid({
  photos,
  children,
}: {
  photos: Photo[];
  children: (item: GalleryItem) => React.ReactNode;
}) {
  return (
    <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
      {photos.map(({ item, hidden }) => (
        <li key={item.src} data-src={item.src}>
          <div className="relative aspect-square overflow-hidden rounded bg-surface">
            <Image
              src={item.thumbSrc ?? item.previewSrc ?? item.src}
              alt={formatTitle(item.name)}
              fill
              unoptimized={item.unoptimized}
              sizes="(min-width: 640px) 200px, 50vw"
              className={`object-cover ${hidden ? 'opacity-40' : ''}`}
            />
          </div>
          <div className="mt-1 flex flex-wrap gap-x-4">{children(item)}</div>
        </li>
      ))}
    </ul>
  );
}

function Action({
  danger = false,
  disabled,
  onClick,
  children,
}: {
  danger?: boolean;
  disabled: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`py-1 text-xs font-semibold disabled:opacity-50 ${
        danger ? 'text-red-300 hover:text-red-200' : 'text-cream/70 hover:text-cream'
      }`}
    >
      {children}
    </button>
  );
}

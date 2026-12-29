'use client';

import { useEffect, useState } from 'react';

import { makePreview } from '../upload-helpers';
import { FULL, isFull, type Crop } from './crop';
import CropDialog from './CropDialog';

/** The chosen photos as they will be uploaded. Clicking one crops it. */
export default function CropPreviews({
  files,
  crops,
  onChange,
  disabled,
}: {
  files: File[];
  crops: ReadonlyMap<File, Crop>;
  onChange: (crops: ReadonlyMap<File, Crop>) => void;
  disabled: boolean;
}) {
  const [editing, setEditing] = useState<File | null>(null);

  if (files.length === 0) {
    return null;
  }

  const save = (file: File, crop: Crop) => {
    const next = new Map(crops);
    if (isFull(crop)) {
      next.delete(file);
    } else {
      next.set(file, crop);
    }
    onChange(next);
    setEditing(null);
  };

  return (
    <>
      <p className="mt-5 text-sm text-cream/60">
        Click a photo to crop it. This is optional.
      </p>
      <ul className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-5">
        {files.map((file, index) => (
          <li key={`${index}-${file.name}`}>
            <button
              type="button"
              disabled={disabled}
              onClick={() => setEditing(file)}
              aria-label={`Crop ${file.name}`}
              className="block w-full rounded focus:outline-none focus-visible:ring-4 focus-visible:ring-orchid/40 disabled:opacity-50"
            >
              <Preview file={file} crop={crops.get(file)} />
              <span className="mt-1 block text-xs font-semibold text-cream/70">
                {crops.has(file) ? 'Cropped' : 'Crop'}
              </span>
            </button>
          </li>
        ))}
      </ul>

      {editing ? (
        <CropDialog
          file={editing}
          initial={crops.get(editing) ?? FULL}
          onSave={(crop) => save(editing, crop)}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </>
  );
}

function Preview({ file, crop }: { file: File; crop?: Crop }) {
  const [src, setSrc] = useState('');

  useEffect(() => {
    let current = true;
    let url = '';

    makePreview(file, crop, () => current)
      .then((blob) => {
        if (blob && current) {
          url = URL.createObjectURL(blob);
          setSrc(url);
        }
      })
      // An unreadable photo stays blank here; uploading it names the problem.
      .catch(() => {});

    return () => {
      current = false;
      URL.revokeObjectURL(url);
    };
  }, [file, crop]);

  return (
    <span className="flex aspect-square items-center justify-center overflow-hidden rounded bg-ink">
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="max-h-full max-w-full" />
      ) : null}
    </span>
  );
}

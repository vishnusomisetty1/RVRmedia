'use client';

import { useState } from 'react';

import { formatSize } from '@/lib/format-size';

const PHOTO_NAME = /\.(jpe?g|png)$/i;

export default function PhotoPicker({
  files,
  onChange,
  disabled,
  prompt,
}: {
  files: File[];
  onChange: (files: File[]) => void;
  disabled: boolean;
  prompt: string;
}) {
  const [skipped, setSkipped] = useState(0);
  const [dragging, setDragging] = useState(false);

  const choose = (list: FileList) => {
    const all = [...list];
    const photos = all.filter((file) => PHOTO_NAME.test(file.name));
    setSkipped(all.length - photos.length);
    onChange(photos);
  };

  return (
    <label
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        if (!disabled) {
          choose(event.dataTransfer.files);
        }
      }}
      className={`mt-5 flex cursor-pointer flex-col items-center rounded-lg border border-dashed px-4 py-10 text-center transition-colors focus-within:border-orchid hover:border-orchid ${
        dragging ? 'border-orchid bg-orchid/10' : 'border-cream/30'
      }`}
    >
      <span className="font-semibold text-cream">
        {files.length > 0
          ? `${files.length} photos selected (${formatSize(
              files.reduce((sum, file) => sum + file.size, 0),
            )})`
          : prompt}
      </span>
      <span className="mt-1 text-sm text-cream/60">
        {skipped > 0
          ? `${skipped} skipped. Only JPEG and PNG photos work.`
          : 'Full-size JPEGs exported from Lightroom'}
      </span>
      <input
        type="file"
        multiple
        accept=".jpg,.jpeg,.png"
        disabled={disabled}
        onChange={(event) => {
          if (event.target.files?.length) {
            choose(event.target.files);
          }
          event.target.value = '';
        }}
        className="sr-only"
      />
    </label>
  );
}

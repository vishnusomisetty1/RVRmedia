'use client';

import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';

import {
  centered,
  FULL,
  moveCrop,
  resizeCrop,
  type Corner,
  type Crop,
} from './crop';

const SHAPES = [
  { label: 'Free', aspect: null },
  { label: 'Wide', aspect: 3 / 2 },
  { label: 'Square', aspect: 1 },
  { label: 'Tall', aspect: 4 / 5 },
];

const CORNERS: { id: Corner; label: string; className: string }[] = [
  { id: 'nw', label: 'Top left', className: '-left-4 -top-4 cursor-nwse-resize' },
  { id: 'ne', label: 'Top right', className: '-right-4 -top-4 cursor-nesw-resize' },
  { id: 'sw', label: 'Bottom left', className: '-bottom-4 -left-4 cursor-nesw-resize' },
  { id: 'se', label: 'Bottom right', className: '-bottom-4 -right-4 cursor-nwse-resize' },
];

const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-0.01, 0],
  ArrowRight: [0.01, 0],
  ArrowUp: [0, -0.01],
  ArrowDown: [0, 0.01],
};

export default function CropDialog({
  file,
  initial,
  onSave,
  onClose,
}: {
  file: File;
  initial: Crop;
  onSave: (crop: Crop) => void;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; crop: Crop } | null>(null);
  const [src, setSrc] = useState('');
  const [crop, setCrop] = useState(initial);
  const [aspect, setAspect] = useState<number | null>(null);
  const [photoAspect, setPhotoAspect] = useState(1);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  // The box is measured in fractions of the photo, so its shape is too.
  const ratio = aspect && aspect / photoAspect;

  const change = (from: Crop, corner: Corner | null, dx: number, dy: number) =>
    setCrop(
      corner
        ? resizeCrop(from, corner, dx, dy, ratio)
        : moveCrop(from, dx, dy),
    );

  const handlers = (corner: Corner | null) => ({
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current = { x: event.clientX, y: event.clientY, crop };
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      const start = drag.current;
      const frame = frameRef.current?.getBoundingClientRect();
      if (!start || !frame) {
        return;
      }
      event.stopPropagation();
      change(
        start.crop,
        corner,
        (event.clientX - start.x) / frame.width,
        (event.clientY - start.y) / frame.height,
      );
    },
    onPointerUp: () => {
      drag.current = null;
    },
    onPointerCancel: () => {
      drag.current = null;
    },
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      const step = ARROWS[event.key];
      if (step) {
        event.preventDefault();
        event.stopPropagation();
        change(crop, corner, ...step);
      }
    },
  });

  return (
    <dialog
      ref={dialogRef}
      aria-label={`Crop ${file.name}`}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="m-auto max-h-[100dvh] max-w-[100vw] rounded-lg bg-surface p-5 text-cream backdrop:bg-black/80 sm:p-7"
    >
      <div className="flex flex-wrap justify-center gap-2">
        {SHAPES.map((shape) => (
          <button
            key={shape.label}
            type="button"
            aria-pressed={shape.aspect === aspect}
            onClick={() => {
              setAspect(shape.aspect);
              if (shape.aspect) {
                setCrop(centered(shape.aspect / photoAspect));
              }
            }}
            className={`rounded-full border px-4 py-2 text-sm font-semibold transition-colors ${
              shape.aspect === aspect
                ? 'border-violet bg-violet'
                : 'border-cream/25 text-cream/80 hover:border-cream/60'
            }`}
          >
            {shape.label}
          </button>
        ))}
      </div>

      <div className="mt-6 flex justify-center px-4">
        <div ref={frameRef} className="relative touch-none select-none">
          {src ? (
            // A local file, so there is nothing for next/image to optimize.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={src}
              alt=""
              draggable={false}
              onLoad={({ currentTarget }) =>
                setPhotoAspect(
                  currentTarget.naturalWidth / currentTarget.naturalHeight,
                )
              }
              className="block max-h-[60dvh] max-w-full"
            />
          ) : null}
          <div className="absolute inset-0 overflow-hidden">
            {/* The huge shadow darkens everything outside the box. */}
            <div
              className="absolute shadow-[0_0_0_9999px_rgba(0,0,0,0.65)]"
              style={toStyle(crop)}
            />
          </div>
          <div
            role="group"
            tabIndex={0}
            aria-label="Crop area. Use the arrow keys to move it."
            {...handlers(null)}
            className="absolute cursor-move border-2 border-cream focus:outline-none focus-visible:border-orchid"
            style={toStyle(crop)}
          >
            {CORNERS.map(({ id, label, className }) => (
              <button
                key={id}
                type="button"
                aria-label={`${label} corner. Use the arrow keys to resize.`}
                {...handlers(id)}
                className={`absolute flex h-8 w-8 touch-none items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-orchid ${className}`}
              >
                <span className="h-4 w-4 rounded-full border-2 border-violet bg-cream" />
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-6 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => {
            setAspect(null);
            setCrop(FULL);
          }}
          className="py-2 text-sm font-semibold text-cream/70 hover:text-cream"
        >
          Reset
        </button>
        <div className="flex items-center gap-5">
          <button
            type="button"
            onClick={onClose}
            className="py-2 text-sm font-semibold text-cream/70 hover:text-cream"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onSave(crop)}
            className="rounded-full bg-violet px-6 py-3 text-sm font-semibold transition-colors hover:bg-violet-dark"
          >
            Done
          </button>
        </div>
      </div>
    </dialog>
  );
}

function toStyle({ x, y, width, height }: Crop) {
  return {
    left: `${x * 100}%`,
    top: `${y * 100}%`,
    width: `${width * 100}%`,
    height: `${height * 100}%`,
  };
}

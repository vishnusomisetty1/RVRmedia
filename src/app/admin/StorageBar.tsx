import { formatSize } from '@/lib/format-size';

const FREE_BYTES = 10e9;
// Cloudflare R2 Standard storage, per GB each month past the free 10 GB.
const PRICE_PER_GB = 0.0185;

export default function StorageBar({ bytes }: { bytes: number }) {
  const percent = Math.min((bytes / FREE_BYTES) * 100, 100);
  const extra = Math.max(bytes - FREE_BYTES, 0);
  const cost = (extra / 1e9) * PRICE_PER_GB;

  return (
    <section className="mt-8">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-sm font-semibold text-cream">Cloudflare storage</h2>
        <p className="text-sm tabular-nums text-cream/70">
          {formatSize(bytes)} used (first 10 GB is free)
        </p>
      </div>
      <div
        role="meter"
        aria-label="Cloudflare storage used"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(percent)}
        aria-valuetext={`${formatSize(bytes)} used, first 10 GB is free`}
        className="mt-2 h-2 overflow-hidden rounded-full bg-cream/15"
      >
        <div
          className={`h-full rounded-full ${extra > 0 ? 'bg-amber-400' : 'bg-orchid'}`}
          style={{ width: `${percent}%` }}
        />
      </div>
      {extra > 0 ? (
        <p className="mt-2 text-sm text-amber-200">
          {formatSize(extra)} over the free amount, about $
          {Math.max(cost, 0.01).toFixed(2)} a month at this size.
        </p>
      ) : null}
    </section>
  );
}

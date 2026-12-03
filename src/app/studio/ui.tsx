/** Small shared pieces for the admin gallery screens. */

export const inputClass =
  'w-full rounded-md border border-cream/15 bg-ink/60 px-4 py-3 text-cream placeholder:text-cream/30 focus:border-orchid focus:outline-none focus:ring-2 focus:ring-orchid/30';

export const primaryButton =
  'inline-flex items-center justify-center rounded-full bg-violet px-6 py-3 text-xs font-semibold uppercase tracking-[0.2em] text-cream transition-colors hover:bg-violet-dark disabled:cursor-not-allowed disabled:opacity-50';

export const ghostButton =
  'inline-flex items-center justify-center rounded-full border border-cream/20 px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.2em] text-cream/80 transition-colors hover:border-orchid hover:text-cream disabled:cursor-not-allowed disabled:opacity-50';

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-xs font-semibold uppercase tracking-[0.2em] text-cream/60">
        {label}
      </span>
      {children}
      {hint ? <span className="mt-1.5 block text-xs text-cream/40">{hint}</span> : null}
    </label>
  );
}

export function Panel({
  title,
  children,
  className = '',
}: {
  title: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-lg border border-cream/10 bg-surface/60 p-6 ${className}`}
    >
      <h2 className="mb-5 font-display text-2xl text-cream">{title}</h2>
      {children}
    </section>
  );
}

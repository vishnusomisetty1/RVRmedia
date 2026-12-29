/** Shown as plain text so the admin can see what they are about to send. */
export default function PasswordField({
  label,
  hint,
  value,
  onChange,
  disabled,
}: {
  label: string;
  hint: string;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
}) {
  return (
    <div className="mt-5">
      <label
        htmlFor="gallery-password"
        className="block text-sm font-semibold text-cream"
      >
        {label}
      </label>
      <input
        id="gallery-password"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        minLength={6}
        maxLength={200}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        aria-describedby="gallery-password-hint"
        className="mt-2 w-full rounded-lg border border-cream/20 bg-ink px-4 py-3 text-cream focus:border-orchid focus:outline-none disabled:opacity-50"
      />
      <p id="gallery-password-hint" className="mt-2 text-sm text-cream/60">
        {hint}
      </p>
    </div>
  );
}

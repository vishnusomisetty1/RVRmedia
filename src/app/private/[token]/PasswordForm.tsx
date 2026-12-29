export default function PasswordForm({
  token,
  wrong,
}: {
  token: string;
  wrong: boolean;
}) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-ink px-6 py-28">
      <form
        method="post"
        action={`/private/${token}/unlock`}
        className="w-full max-w-sm"
      >
        <h1 className="font-display text-4xl text-cream">
          This gallery is private
        </h1>
        <label
          htmlFor="password"
          className="mt-6 block text-sm font-semibold text-cream"
        >
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          required
          autoFocus
          maxLength={200}
          autoComplete="current-password"
          aria-describedby={wrong ? 'password-error' : undefined}
          aria-invalid={wrong}
          className="mt-2 w-full rounded-lg border border-cream/20 bg-surface px-4 py-3 text-cream focus:border-orchid focus:outline-none"
        />
        {wrong ? (
          <p
            id="password-error"
            role="alert"
            className="mt-2 text-sm text-red-300"
          >
            That password is not right. Check it and try again.
          </p>
        ) : null}
        <button
          type="submit"
          className="mt-5 w-full rounded-full bg-violet px-6 py-3 text-sm font-semibold text-cream transition-colors hover:bg-violet-dark"
        >
          View photos
        </button>
      </form>
    </main>
  );
}

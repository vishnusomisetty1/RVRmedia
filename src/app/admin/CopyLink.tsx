'use client';

import { useState } from 'react';

export default function CopyLink({ token }: { token: string }) {
  const [copied, setCopied] = useState(false);

  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(
          `${window.location.origin}/private/${token}`,
        );
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }}
      className="rounded-full bg-violet px-4 py-2 text-xs font-semibold text-cream transition-colors hover:bg-violet-dark"
    >
      {copied ? 'Copied' : 'Copy link'}
    </button>
  );
}

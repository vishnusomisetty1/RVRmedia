'use client';

import { useEffect } from 'react';

export default function UploadProgress({ fraction }: { fraction: number }) {
  const percent = Math.floor(fraction * 100);

  // Closing the tab would kill the upload, so have the browser ask first.
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  return (
    <div className="mt-5">
      <div
        role="progressbar"
        aria-label="Upload progress"
        aria-valuenow={percent}
        className="h-2 overflow-hidden rounded-full bg-cream/15"
      >
        <div
          className="h-full bg-orchid transition-[width]"
          style={{ width: `${fraction * 100}%` }}
        />
      </div>
      <p className="mt-2 text-sm text-cream/70">
        {percent}% done. Keep this tab open.
      </p>
    </div>
  );
}

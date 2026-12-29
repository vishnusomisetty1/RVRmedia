'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

import CopyLink from './CopyLink';
import PasswordField from './PasswordField';
import PhotoPicker from './PhotoPicker';
import { createGallery } from './upload-gallery';
import UploadProgress from './UploadProgress';

type Status =
  | { step: 'idle' }
  | { step: 'uploading'; fraction: number }
  | { step: 'done'; token: string; title: string; locked: boolean }
  | { step: 'failed'; message: string };

export default function GalleryUploader() {
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [password, setPassword] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [status, setStatus] = useState<Status>({ step: 'idle' });
  const uploading = status.step === 'uploading';

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const name = title.trim();
    setStatus({ step: 'uploading', fraction: 0 });

    try {
      const token = await createGallery(
        { title: name, password, files },
        (fraction) => setStatus({ step: 'uploading', fraction }),
      );
      setStatus({ step: 'done', token, title: name, locked: Boolean(password.trim()) });
      setTitle('');
      setPassword('');
      setFiles([]);
      router.refresh();
    } catch (cause) {
      setStatus({
        step: 'failed',
        message: cause instanceof Error ? cause.message : 'The upload failed.',
      });
    }
  };

  return (
    <form
      onSubmit={submit}
      className="mt-8 rounded-lg border border-cream/10 bg-surface p-5 sm:p-7"
    >
      <label
        htmlFor="gallery-title"
        className="block text-sm font-semibold text-cream"
      >
        Client or event name
      </label>
      <input
        id="gallery-title"
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        disabled={uploading}
        required
        maxLength={120}
        placeholder="Smith Graduation"
        className="mt-2 w-full rounded-lg border border-cream/20 bg-ink px-4 py-3 text-cream placeholder:text-cream/40 focus:border-orchid focus:outline-none"
      />

      <PasswordField
        label="Password (optional)"
        hint="Write it down. It cannot be looked up later, only changed."
        value={password}
        onChange={setPassword}
        disabled={uploading}
      />

      <PhotoPicker
        files={files}
        onChange={(chosen) => {
          setFiles(chosen);
          setStatus({ step: 'idle' });
        }}
        disabled={uploading}
        prompt="Drop photos here, or click to choose"
      />

      {uploading ? (
        <UploadProgress fraction={status.fraction} />
      ) : (
        <button
          type="submit"
          disabled={files.length === 0 || !title.trim()}
          className="mt-5 rounded-full bg-violet px-6 py-3 text-sm font-semibold text-cream transition-colors hover:bg-violet-dark disabled:cursor-not-allowed disabled:opacity-50"
        >
          Upload and create link
        </button>
      )}

      {status.step === 'failed' ? (
        <p role="alert" className="mt-4 text-sm text-red-300">
          {status.message}
        </p>
      ) : null}

      {status.step === 'done' ? (
        <div
          role="status"
          className="mt-5 flex flex-wrap items-center gap-4 text-cream"
        >
          <span>
            {status.title} is ready to send.
            {status.locked ? ' Remember to send the password too.' : ''}
          </span>
          <CopyLink token={status.token} />
        </div>
      ) : null}
    </form>
  );
}

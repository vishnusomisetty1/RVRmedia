import { NextResponse, type NextRequest } from 'next/server';

import { getMeta, signedUrl } from '@/lib/galleries';
import { isUnlocked } from '@/lib/gallery-password';
import { isExpired, keys } from '@/lib/r2';

type Params = { params: Promise<{ token: string; file: string }> };

/**
 * Serves one gallery image.
 *
 * Rather than streaming the bytes (which would put every megabyte through
 * Vercel's bandwidth), this checks access and then redirects to a short-lived
 * signed R2 URL. The browser pulls the file straight from Cloudflare, where
 * egress is free.
 */
export async function GET(request: NextRequest, { params }: Params) {
  const { token, file } = await params;
  const size = new URL(request.url).searchParams.get('size');

  const meta = await getMeta(token);

  if (!meta || isExpired(meta) || !isUnlocked(meta, request.cookies)) {
    return new NextResponse('Not found', { status: 404 });
  }

  // Only files this gallery actually lists, so the key cannot be steered
  // somewhere else via the URL.
  if (!meta.photos.some((photo) => photo.file === file)) {
    return new NextResponse('Not found', { status: 404 });
  }

  const url =
    size === 'original'
      ? await signedUrl(keys.original(token, file), { downloadName: file })
      : await signedUrl(
          size === 'full' ? keys.full(token, file) : keys.thumb(token, file),
        );

  return NextResponse.redirect(url, {
    status: 307,
    headers: {
      // Let the browser reuse the redirect without re-invoking a function,
      // but keep it out of any shared cache since it is gallery-specific.
      'Cache-Control': 'private, max-age=3000',
    },
  });
}

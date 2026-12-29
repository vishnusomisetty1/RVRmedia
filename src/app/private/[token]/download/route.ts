import { NextResponse, type NextRequest } from 'next/server';

import { getMeta, signedUrl } from '@/lib/galleries';
import { isUnlocked } from '@/lib/gallery-password';
import { isExpired, keys } from '@/lib/r2';

type Params = { params: Promise<{ token: string }> };

/** Sends the browser to the album zip on R2, which was made at upload time. */
export async function GET(request: NextRequest, { params }: Params) {
  const { token } = await params;
  const meta = await getMeta(token);

  if (!meta || isExpired(meta) || !isUnlocked(meta, request.cookies)) {
    return new NextResponse('Not found', { status: 404 });
  }

  const name = meta.title.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const url = await signedUrl(keys.zip(token), {
    downloadName: `${name || 'photos'}.zip`,
  });

  return NextResponse.redirect(url, {
    status: 307,
    headers: { 'Cache-Control': 'no-store' },
  });
}

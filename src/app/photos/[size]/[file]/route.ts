import { NextResponse } from 'next/server';

import { signedUrl } from '@/lib/galleries';
import { portfolioKey } from '@/lib/portfolio';
import { isR2Configured } from '@/lib/r2';

type Params = { params: Promise<{ size: string; file: string }> };

const HOUR = 60 * 60;

/** Sends the browser to an uploaded portfolio photo on R2. */
export async function GET(_request: Request, { params }: Params) {
  const { size, file } = await params;

  if (
    (size !== 'thumb' && size !== 'full') ||
    !/^[A-Za-z0-9_-]+\.jpg$/.test(file) ||
    !isR2Configured()
  ) {
    return new NextResponse('Not found', { status: 404 });
  }

  // The signature far outlives the cached redirect, so a cached one still works.
  const url = await signedUrl(portfolioKey(size, file), { ttl: 24 * HOUR });

  return NextResponse.redirect(url, {
    status: 307,
    headers: { 'Cache-Control': `public, max-age=${HOUR}, s-maxage=${HOUR}` },
  });
}

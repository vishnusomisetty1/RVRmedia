import { NextResponse } from 'next/server';

import { getStudioUser } from '@/lib/client-galleries/admin-auth';
import {
  putLocalImage,
  storageMode,
  verifyKeySignature,
} from '@/lib/client-galleries/storage';

const MAX_BYTES = 25 * 1024 * 1024;

/**
 * Dev-only stand-in for an R2 presigned PUT, used when R2 is not configured.
 * Requires a signed-in studio user, and only accepts keys the server signed
 * in requestUploadAction.
 */
export async function PUT(request: Request) {
  if (storageMode() !== 'local') {
    return new NextResponse('Not found', { status: 404 });
  }
  if (!(await getStudioUser())) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  const search = new URL(request.url).searchParams;
  const key = search.get('key') ?? '';
  const sig = search.get('sig') ?? '';

  if (!key.startsWith('client-galleries/') || !verifyKeySignature(key, sig)) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  const body = new Uint8Array(await request.arrayBuffer());
  if (body.byteLength === 0 || body.byteLength > MAX_BYTES) {
    return new NextResponse('Bad size', { status: 413 });
  }

  await putLocalImage(key, body);
  return new NextResponse(null, { status: 200 });
}

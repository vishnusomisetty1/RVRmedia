import { NextResponse } from 'next/server';

import { getStudioUser } from '@/lib/client-galleries/admin-auth';
import { servePhoto } from '@/lib/client-galleries/serve';
import { getGallery } from '@/lib/client-galleries/store';

type Params = { params: Promise<{ id: string; file: string }> };

/** Photographer's view of a gallery image. Signed-in studio users only. */
export async function GET(request: Request, { params }: Params) {
  if (!(await getStudioUser())) {
    return new NextResponse('Not found', { status: 404 });
  }
  const { id, file } = await params;
  const gallery = await getGallery(id);
  if (!gallery) {
    return new NextResponse('Not found', { status: 404 });
  }
  return servePhoto(request, gallery, file);
}

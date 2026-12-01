import { NextResponse } from 'next/server';

import { hasAccess } from '@/lib/client-galleries/access';
import { servePhoto } from '@/lib/client-galleries/serve';
import { getGallery } from '@/lib/client-galleries/store';

type Params = { params: Promise<{ id: string; file: string }> };

/** Client image route: only answers once the gallery password was entered. */
export async function GET(request: Request, { params }: Params) {
  const { id, file } = await params;
  const gallery = await getGallery(id);

  if (!gallery || !(await hasAccess(gallery))) {
    return new NextResponse('Not found', { status: 404 });
  }

  return servePhoto(request, gallery, file);
}

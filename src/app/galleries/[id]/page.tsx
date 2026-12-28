import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { hasAccess } from '@/lib/client-galleries/access';
import { getGallery } from '@/lib/client-galleries/store';
import { toPublic } from '@/lib/client-galleries/types';

import Collage from './Collage';
import PasswordGate from './PasswordGate';

export const dynamic = 'force-dynamic';

// Private by design: never indexed, never followed.
export const metadata: Metadata = {
  title: 'Client Gallery',
  robots: { index: false, follow: false, nocache: true },
};

type Props = { params: Promise<{ id: string }> };

export default async function ClientGalleryPage({ params }: Props) {
  const { id } = await params;
  const gallery = await getGallery(id);
  if (!gallery) notFound();

  if (!(await hasAccess(gallery))) {
    return <PasswordGate galleryId={gallery.id} title={gallery.title} />;
  }

  return <Collage gallery={toPublic(gallery)} />;
}

export type ClientPhoto = {
  /** Stored file name, the same under thumb/ and full/. */
  file: string;
  /** The photographer's original file name, used for downloads. */
  name: string;
  /** Pixel size of the full image. Drives the collage layout. */
  width: number;
  height: number;
  /** Lightroom asset id when imported from an album, to skip re-imports. */
  sourceId?: string;
};

export type ClientGallery = {
  id: string;
  title: string;
  clientName: string;
  /** ISO date (yyyy-mm-dd) of the event, optional. */
  eventDate?: string;
  createdAt: string;
  /** Display name of the photographer who created it. */
  createdBy?: string;
  /** scrypt hash of the client password. The password itself is never stored. */
  passwordHash: string;
  passwordSalt: string;
  /** Optional link to a full-resolution delivery (Drive, WeTransfer...). */
  downloadUrl?: string;
  coverFile?: string;
  /** The Lightroom shared album this gallery was imported from, if any. */
  lightroomUrl?: string;
  photos: ClientPhoto[];
};

/** What the client-facing page is allowed to see. */
export type PublicGallery = Omit<
  ClientGallery,
  'passwordHash' | 'passwordSalt' | 'lightroomUrl' | 'createdBy'
>;

export function toPublic(gallery: ClientGallery): PublicGallery {
  // The Lightroom link is public on Adobe's side, so a client who saw it
  // could skip the password. It stays admin-only.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { passwordHash, passwordSalt, lightroomUrl, createdBy, ...rest } = gallery;
  return { ...rest, photos: rest.photos.map(({ sourceId: _s, ...p }) => p) };
}

export function coverPhoto(gallery: PublicGallery): ClientPhoto | undefined {
  return (
    gallery.photos.find((photo) => photo.file === gallery.coverFile) ??
    gallery.photos[0]
  );
}

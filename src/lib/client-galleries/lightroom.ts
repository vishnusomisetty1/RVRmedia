import 'server-only';

/**
 * Reads a public Lightroom shared album (lightroom.adobe.com/shares/...).
 *
 * Lightroom has no documented API for shared albums. This uses the same
 * public endpoints the Lightroom web viewer itself calls, which need no
 * login for an album shared as "Anyone can view":
 *
 *   GET /shares/<spaceId>                                  page, embeds album id
 *   GET /v2/spaces/<spaceId>/albums/<albumId>/assets?...  photo list (paged)
 *   GET /v2/spaces/<spaceId>/assets/.../renditions/<id>   2048 / 1280px JPEGs
 *
 * Responses are prefixed with `while (1) {}` (anti JSON-hijacking).
 * Renditions are edited JPEGs with metadata already stripped.
 *
 * Every outbound URL is rebuilt here from validated ids, so nothing a
 * browser sends back can point the server at an arbitrary host.
 */

const ORIGIN = 'https://lightroom.adobe.com';
const HEX32 = /^[0-9a-f]{32}$/;
const RENDITION_HREF =
  /^assets\/[0-9a-f]{32}\/revisions\/[0-9a-f]{32}\/renditions\/[0-9a-f]{32}$/;
const PAGE_HREF = /^albums\/[0-9a-f]{32}\/assets\?[^\s#]*$/;
const MAX_PHOTOS = 2000;
const TIMEOUT_MS = 20_000;

export type LightroomAsset = {
  /** Lightroom asset id, kept so re-imports skip photos already copied. */
  id: string;
  fileName: string;
  /** Rendition paths relative to the space. */
  full: string;
  thumb: string;
};

export type LightroomAlbum = {
  spaceId: string;
  albumId: string;
  title: string;
  shareUrl: string;
  assets: LightroomAsset[];
};

export class LightroomError extends Error {}

/** Turns whatever the photographer pasted into a canonical share URL. */
export async function resolveShareUrl(input: string): Promise<string> {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    throw new LightroomError('That is not a link. Paste the Lightroom share link.');
  }

  // adobe.ly short links redirect to lightroom.adobe.com/shares/<id>.
  if (url.hostname === 'adobe.ly') {
    const response = await timedFetch(url.toString(), { redirect: 'manual' });
    const location = response.headers.get('location');
    if (!location) {
      throw new LightroomError('That adobe.ly link did not lead to a Lightroom album.');
    }
    url = new URL(location, url);
  }

  const match = url.pathname.match(/^\/shares\/([0-9a-f]{32})\/?$/);
  if (url.hostname !== 'lightroom.adobe.com' || !match) {
    throw new LightroomError(
      'Use a Lightroom shared album link, like https://lightroom.adobe.com/shares/…',
    );
  }
  return `${ORIGIN}/shares/${match[1]}`;
}

export async function readAlbum(input: string): Promise<LightroomAlbum> {
  const shareUrl = await resolveShareUrl(input);
  const spaceId = shareUrl.split('/').pop()!;

  const page = await timedFetch(shareUrl);
  if (!page.ok) {
    throw new LightroomError(`Lightroom returned ${page.status} for that album.`);
  }
  const html = (await page.text()).replace(/\\"/g, '"');
  const albumId = html.match(/"id":"([0-9a-f]{32})","type":"album"/)?.[1];
  if (!albumId) {
    throw new LightroomError(
      'Could not open that album. In Lightroom, check the link is shared as "Anyone can view".',
    );
  }
  const title = decodeEntities(html.match(/<title>([^<]*)<\/title>/)?.[1] ?? '')
    .replace(/\s*\|\s*Adobe Lightroom\s*$/i, '')
    .trim();

  const assets: LightroomAsset[] = [];
  let next: string | undefined =
    `albums/${albumId}/assets?embed=asset&order_after=-&exclude=incomplete&subtype=image&limit=100`;

  while (next && assets.length < MAX_PHOTOS) {
    const list = await getJson(spaceId, next);
    for (const resource of list.resources ?? []) {
      const asset = toAsset(resource?.asset);
      if (asset) assets.push(asset);
    }
    const href: unknown = list.links?.next?.href;
    next = typeof href === 'string' && PAGE_HREF.test(href) ? href : undefined;
  }

  if (assets.length === 0) {
    throw new LightroomError('That album has no photos Lightroom will share.');
  }

  return { spaceId, albumId, title: title || 'Lightroom album', shareUrl, assets };
}

/** Downloads one rendition after re-validating every part of its URL. */
export async function fetchRendition(
  spaceId: string,
  href: string,
): Promise<Uint8Array> {
  if (!HEX32.test(spaceId) || !RENDITION_HREF.test(href)) {
    throw new LightroomError('Invalid Lightroom photo reference.');
  }
  const response = await timedFetch(`${ORIGIN}/v2/spaces/${spaceId}/${href}`);
  const type = response.headers.get('content-type') ?? '';
  if (!response.ok || !type.startsWith('image/jpeg')) {
    throw new LightroomError(`Lightroom photo unavailable (${response.status}).`);
  }
  return new Uint8Array(await response.arrayBuffer());
}

export function isValidAsset(asset: LightroomAsset): boolean {
  return (
    HEX32.test(asset.id) &&
    RENDITION_HREF.test(asset.full) &&
    RENDITION_HREF.test(asset.thumb)
  );
}

/** Reads width × height from a JPEG's SOF header. */
export function jpegSize(bytes: Uint8Array): { width: number; height: number } | null {
  let i = 2;
  while (i + 9 < bytes.length) {
    if (bytes[i] !== 0xff) return null;
    const marker = bytes[i + 1];
    const length = (bytes[i + 2] << 8) | bytes[i + 3];
    // SOF0–SOF15, excluding DHT (C4), JPG (C8) and DAC (CC).
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return {
        height: (bytes[i + 5] << 8) | bytes[i + 6],
        width: (bytes[i + 7] << 8) | bytes[i + 8],
      };
    }
    i += 2 + length;
  }
  return null;
}

// --------------------------------------------------------------------------

type Json = {
  resources?: { asset?: RawAsset }[];
  links?: { next?: { href?: unknown } };
};

type RawAsset = {
  id?: string;
  subtype?: string;
  links?: Record<string, { href?: string }>;
  payload?: { importSource?: { fileName?: string } };
};

function toAsset(raw: RawAsset | undefined): LightroomAsset | null {
  if (!raw || raw.subtype !== 'image' || !raw.id) return null;
  const links = raw.links ?? {};
  const full =
    links['/rels/rendition_type/2048']?.href ?? links['/rels/rendition_type/1280']?.href;
  const thumb =
    links['/rels/rendition_type/1280']?.href ?? links['/rels/rendition_type/2048']?.href;
  const asset = {
    id: raw.id,
    fileName: raw.payload?.importSource?.fileName ?? `${raw.id}.jpg`,
    full: full ?? '',
    thumb: thumb ?? '',
  };
  return isValidAsset(asset) ? asset : null;
}

async function getJson(spaceId: string, href: string): Promise<Json> {
  const response = await timedFetch(`${ORIGIN}/v2/spaces/${spaceId}/${href}`);
  if (!response.ok) {
    throw new LightroomError(
      response.status === 403
        ? 'Lightroom says this album is not shared publicly. Set it to "Anyone can view".'
        : `Lightroom returned ${response.status} while listing photos.`,
    );
  }
  const text = await response.text();
  return JSON.parse(text.replace(/^while\s*\(1\)\s*\{\s*\}\s*/, '')) as Json;
}

function timedFetch(url: string, init: RequestInit = {}): Promise<Response> {
  return fetch(url, {
    ...init,
    cache: 'no-store',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
}

function decodeEntities(value: string): string {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'");
}

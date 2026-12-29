/**
 * Just enough of the zip format to build an album and later change it without
 * re-sending the photos already in it. Files are stored uncompressed, because
 * JPEGs do not shrink. Names must be ASCII and each file under 4 GB; the zip
 * itself can be larger.
 */
export type ZipFile = { name: string; data: Blob; crc: number };

/** A file inside an existing zip: its details and the bytes it occupies. */
export type StoredFile = {
  name: string;
  size: number;
  crc: number;
  start: number;
  end: number;
};

/** A run of bytes in the new zip: new data, or a range of the existing zip. */
export type Segment =
  | { size: number; blob: Blob }
  | { size: number; storedAt: number };

const MAX_32 = 0xffffffff;
// 1 January 1980, the earliest date the format can hold.
const DOS_DATE = 0x21;
// Room for the file list of several thousand photos.
const TAIL_SIZE = 1024 * 1024;

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let bit = 0; bit < 8; bit += 1) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  return c >>> 0;
});

export function crc32(bytes: Uint8Array): number {
  let crc = MAX_32;
  for (let index = 0; index < bytes.length; index += 1) {
    crc = CRC_TABLE[(crc ^ bytes[index]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ MAX_32) >>> 0;
}

/** Lays out a zip holding files kept from an existing one, then new files. */
export function planZip(kept: StoredFile[], added: ZipFile[]): Segment[] {
  const segments: Segment[] = [];
  const listing: (Omit<StoredFile, 'start' | 'end'> & { offset: number })[] = [];
  let offset = 0;

  for (const { name, size, crc, start, end } of kept) {
    const previous = segments.at(-1);

    if (
      previous &&
      'storedAt' in previous &&
      previous.storedAt + previous.size === start
    ) {
      previous.size += end - start;
    } else {
      segments.push({ size: end - start, storedAt: start });
    }

    listing.push({ name, size, crc, offset });
    offset += end - start;
  }

  for (const { name, data, crc } of added) {
    const header = localHeader(name, data.size, crc);
    segments.push(
      { size: header.length, blob: new Blob([header]) },
      { size: data.size, blob: data },
    );
    listing.push({ name, size: data.size, crc, offset });
    offset += header.length + data.size;
  }

  const directory = new Blob(centralDirectory(listing, offset));
  segments.push({ size: directory.size, blob: directory });
  return segments;
}

/** Picks out the pieces of the plan that fall between two byte positions. */
export function sliceSegments(
  segments: Segment[],
  start: number,
  end: number,
): Segment[] {
  const pieces: Segment[] = [];
  let at = 0;

  for (const segment of segments) {
    const from = Math.max(start - at, 0);
    const to = Math.min(end - at, segment.size);

    if (from < to) {
      pieces.push(
        'blob' in segment
          ? { size: to - from, blob: segment.blob.slice(from, to) }
          : { size: to - from, storedAt: segment.storedAt + from },
      );
    }

    at += segment.size;
  }

  return pieces;
}

/** Lists the files in an existing zip by reading only its last megabyte. */
export async function readZipListing(
  size: number,
  read: (start: number, end: number) => Promise<Uint8Array>,
): Promise<StoredFile[]> {
  const tailStart = Math.max(0, size - TAIL_SIZE);
  const tail = await read(tailStart, size);
  const view = new DataView(tail.buffer, tail.byteOffset, tail.byteLength);
  const end = tail.length - 22;

  if (end < 0 || view.getUint32(end, true) !== 0x06054b50) {
    throw new Error('The existing zip could not be read.');
  }

  const count = view.getUint16(end + 10, true);
  let directoryStart = view.getUint32(end + 16, true);

  if (directoryStart === MAX_32) {
    const record64 = Number(view.getBigUint64(end - 20 + 8, true)) - tailStart;
    directoryStart = Number(view.getBigUint64(record64 + 48, true));
  }

  const files: StoredFile[] = [];
  let at = directoryStart - tailStart;

  if (at < 0) {
    throw new Error('The existing zip has too many files to edit.');
  }

  for (let index = 0; index < count; index += 1) {
    const nameLength = view.getUint16(at + 28, true);
    const extraLength = view.getUint16(at + 30, true);
    let start = view.getUint32(at + 42, true);

    // Our own Zip64 entries carry only the offset, right after a 4-byte tag.
    if (start === MAX_32) {
      start = Number(view.getBigUint64(at + 46 + nameLength + 4, true));
    }

    files.push({
      name: new TextDecoder().decode(
        tail.subarray(at + 46, at + 46 + nameLength),
      ),
      crc: view.getUint32(at + 16, true),
      size: view.getUint32(at + 24, true),
      start,
      end: directoryStart,
    });
    at += 46 + nameLength + extraLength + view.getUint16(at + 32, true);
  }

  // Files sit back to back, so each ends where the next begins.
  files.forEach((file, index) => {
    file.end = files[index + 1]?.start ?? directoryStart;
  });

  return files;
}

function localHeader(name: string, size: number, crc: number) {
  const nameBytes = encodeName(name);

  return concat([
    record(30, [
      [4, 0x04034b50],
      [2, 20],
      [2, 0],
      [2, 0],
      [2, 0],
      [2, DOS_DATE],
      [4, crc],
      [4, size],
      [4, size],
      [2, nameBytes.length],
      [2, 0],
    ]),
    nameBytes,
  ]);
}

function centralDirectory(
  files: { name: string; size: number; crc: number; offset: number }[],
  directoryStart: number,
) {
  const parts: Uint8Array<ArrayBuffer>[] = [];

  for (const { name, size, crc, offset } of files) {
    const nameBytes = encodeName(name);
    // Past 4 GB the real offset moves into a Zip64 extra field.
    const big = offset >= MAX_32;
    const extra = big
      ? record(12, [
          [2, 1],
          [2, 8],
          [8, offset],
        ])
      : new Uint8Array(0);

    parts.push(
      record(46, [
        [4, 0x02014b50],
        [2, big ? 45 : 20],
        [2, big ? 45 : 20],
        [2, 0],
        [2, 0],
        [2, 0],
        [2, DOS_DATE],
        [4, crc],
        [4, size],
        [4, size],
        [2, nameBytes.length],
        [2, extra.length],
        [2, 0],
        [2, 0],
        [2, 0],
        [4, 0],
        [4, big ? MAX_32 : offset],
      ]),
      nameBytes,
      extra,
    );
  }

  const directorySize = parts.reduce((sum, part) => sum + part.length, 0);

  if (directoryStart >= MAX_32) {
    parts.push(
      record(56, [
        [4, 0x06064b50],
        [8, 44],
        [2, 45],
        [2, 45],
        [4, 0],
        [4, 0],
        [8, files.length],
        [8, files.length],
        [8, directorySize],
        [8, directoryStart],
      ]),
      record(20, [
        [4, 0x07064b50],
        [4, 0],
        [8, directoryStart + directorySize],
        [4, 1],
      ]),
    );
  }

  parts.push(
    record(22, [
      [4, 0x06054b50],
      [2, 0],
      [2, 0],
      [2, files.length],
      [2, files.length],
      [4, directorySize],
      [4, Math.min(directoryStart, MAX_32)],
      [2, 0],
    ]),
  );

  return parts;
}

function encodeName(name: string) {
  return new Uint8Array(new TextEncoder().encode(name));
}

/** Packs [byte width, value] pairs, little-endian. */
function record(size: number, fields: [2 | 4 | 8, number][]) {
  const bytes = new Uint8Array(size);
  const view = new DataView(bytes.buffer);
  let at = 0;

  for (const [width, value] of fields) {
    if (width === 2) {
      view.setUint16(at, value, true);
    } else if (width === 4) {
      view.setUint32(at, value, true);
    } else {
      view.setBigUint64(at, BigInt(value), true);
    }
    at += width;
  }

  return bytes;
}

export function concat(chunks: Uint8Array[]) {
  const joined = new Uint8Array(
    chunks.reduce((sum, chunk) => sum + chunk.length, 0),
  );
  let at = 0;

  for (const chunk of chunks) {
    joined.set(chunk, at);
    at += chunk.length;
  }

  return joined;
}

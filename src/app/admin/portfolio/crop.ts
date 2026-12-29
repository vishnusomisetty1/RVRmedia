/** A crop box, as fractions of the photo's width and height. */
export type Crop = { x: number; y: number; width: number; height: number };

export type Corner = 'nw' | 'ne' | 'sw' | 'se';

export const FULL: Crop = { x: 0, y: 0, width: 1, height: 1 };

const MIN = 0.1;

export function isFull({ width, height }: Crop) {
  return width > 0.999 && height > 0.999;
}

/** The biggest centered box of a shape. `ratio` is box width over height. */
export function centered(ratio: number): Crop {
  const width = Math.min(1, ratio);
  const height = width / ratio;
  return { x: (1 - width) / 2, y: (1 - height) / 2, width, height };
}

export function moveCrop(crop: Crop, dx: number, dy: number): Crop {
  return {
    ...crop,
    x: clamp(crop.x + dx, 0, 1 - crop.width),
    y: clamp(crop.y + dy, 0, 1 - crop.height),
  };
}

/** Drags one corner while the opposite one stays put. */
export function resizeCrop(
  crop: Crop,
  corner: Corner,
  dx: number,
  dy: number,
  ratio: number | null,
): Crop {
  const west = corner.endsWith('w');
  const north = corner.startsWith('n');
  const right = crop.x + crop.width;
  const bottom = crop.y + crop.height;
  const roomX = west ? right : 1 - crop.x;
  const roomY = north ? bottom : 1 - crop.y;

  let width = clamp(crop.width + (west ? -dx : dx), Math.min(MIN, roomX), roomX);
  let height = clamp(
    crop.height + (north ? -dy : dy),
    Math.min(MIN, roomY),
    roomY,
  );

  if (ratio) {
    width = Math.min(Math.max(width, height * ratio), roomX, roomY * ratio);
    height = width / ratio;
  }

  return {
    x: west ? right - width : crop.x,
    y: north ? bottom - height : crop.y,
    width,
    height,
  };
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

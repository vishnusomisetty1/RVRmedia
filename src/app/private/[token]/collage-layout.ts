/** Photos in one row, grouped into columns; a column stacks top to bottom. */
export type Block = {
  /** Width over height of the whole row. */
  ratio: number;
  columns: { ratio: number; photos: number[] }[];
};

type Shape = 'single' | 'big-left' | 'big-right' | number;

// Cycled through down the page. A number is a plain row that keeps taking
// photos until it is about that many times wider than it is tall.
const WIDE: Shape[] = ['big-left', 3.4, 'single', 'big-right', 2.4, 4.4];
const NARROW: Shape[] = ['single', 1.7, 'single', 2.6];

// Past these a stacked row gets too tall for the screen, or too thin to enjoy.
const STACK_MIN = 1.8;
const STACK_MAX = 3.4;

/**
 * Arranges photos, in order, into rows of varying size. Every row's shape comes
 * from its photos' own proportions, so nothing is noticeably cropped.
 */
export function layoutCollage(ratios: number[], narrow: boolean): Block[] {
  const shapes = narrow ? NARROW : WIDE;
  const blocks: Block[] = [];
  let next = 0;

  for (let turn = 0; next < ratios.length; turn += 1) {
    const block = makeBlock(shapes[turn % shapes.length], next, ratios, narrow);
    blocks.push(block);
    next += block.columns.reduce((sum, { photos }) => sum + photos.length, 0);
  }

  // A lone portrait left at the end would fill the whole page, so it joins the
  // row above.
  const last = blocks.at(-1);
  if (!narrow && blocks.length > 1 && last && last.ratio < 1.3) {
    const photos = blocks
      .splice(-2)
      .flatMap(({ columns }) => columns.flatMap((column) => column.photos));
    blocks.push(row(photos, ratios));
  }

  return blocks;
}

function makeBlock(
  shape: Shape,
  start: number,
  ratios: number[],
  narrow: boolean,
): Block {
  if (shape === 'single') {
    if (narrow || ratios[start] >= 1.4) {
      return row([start], ratios);
    }
  } else if (typeof shape === 'string' && start + 2 < ratios.length) {
    const groups =
      shape === 'big-left'
        ? [[start], [start + 1, start + 2]]
        : [[start, start + 1], [start + 2]];
    const block = toBlock(groups, ratios);

    if (block.ratio >= STACK_MIN && block.ratio <= STACK_MAX) {
      return block;
    }
  }

  const target = typeof shape === 'number' ? shape : 2.8;
  const photos = [start];
  let sum = ratios[start];

  for (let index = start + 1; index < ratios.length; index += 1) {
    if (Math.abs(sum + ratios[index] - target) >= Math.abs(sum - target)) {
      break;
    }
    photos.push(index);
    sum += ratios[index];
  }

  return row(photos, ratios);
}

function row(photos: number[], ratios: number[]): Block {
  return toBlock(
    photos.map((photo) => [photo]),
    ratios,
  );
}

function toBlock(groups: number[][], ratios: number[]): Block {
  const columns = groups.map((photos) => ({
    photos,
    ratio: 1 / photos.reduce((sum, photo) => sum + 1 / ratios[photo], 0),
  }));

  return {
    columns,
    ratio: columns.reduce((sum, column) => sum + column.ratio, 0),
  };
}

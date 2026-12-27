import { type Vec3, GLOBE_RADIUS, toUnit } from '@/domain/geo';

/** Steps of the integer coordinates in one degree. */
export const STEPS_PER_DEGREE = 1e5;

/** The corner and the side of a square of the map, in integer coordinates. */
export type Square = { x: number; y: number; size: number };

/** Map data in squares. `find` gives the zipped data of a cell, or null where there is none. */
export type CellPack = {
  size: number;
  has: (column: number, row: number) => boolean;
  find: (column: number, row: number) => Blob | null;
};

/** More than any row number. */
const KEY_BASE = 100_000;

export const unitAt = (x: number, y: number) => toUnit(y / STEPS_PER_DEGREE, x / STEPS_PER_DEGREE);

/** The center of a cell in scene units. */
export const centerOf = ({ x, y, size }: Square): Vec3 => {
  const [a, b, c] = unitAt(x + size / 2, y + size / 2);
  return [a * GLOBE_RADIUS, b * GLOBE_RADIUS, c * GLOBE_RADIUS];
};

export async function unzip(data: Blob): Promise<Uint8Array> {
  const unzipped = data.stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(unzipped).arrayBuffer());
}

/** Reads the format that scripts/osm.mjs writes. */
export async function readCellPack(pack: Blob): Promise<CellPack> {
  const indexLength = new DataView(await pack.slice(0, 4).arrayBuffer()).getUint32(0, true);
  let offset = 4 + indexLength;
  const json = new TextDecoder().decode(await unzip(pack.slice(4, offset)));
  const { size, cells } = JSON.parse(json) as { size: number; cells: number[] };
  const ranges = new Map<number, [start: number, end: number]>();
  for (let i = 0; i < cells.length; i += 3) {
    const [column, row, length] = cells.slice(i, i + 3);
    ranges.set(column * KEY_BASE + row, [offset, offset + length]);
    offset += length;
  }
  return {
    size,
    has: (column, row) => ranges.has(column * KEY_BASE + row),
    find: (column, row) => {
      const range = ranges.get(column * KEY_BASE + row);
      return range ? pack.slice(...range) : null;
    },
  };
}

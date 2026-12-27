import { type Vec3, EARTH_RADIUS_KM, GLOBE_RADIUS, toUnit } from '@/domain/geo';

/** From large to small: motorway, primary, secondary, tertiary, residential, and service road. */
export const STREET_LEVELS = 6;
/** Steps of the integer coordinates in one degree. */
const SCALE = 1e5;
const RAD = Math.PI / 180;
/** Long roads repeat their name after this distance. */
const NAME_EVERY_METERS = 1500;
/** The direction of a name comes from this much road to each side. */
const NAME_REACH_METERS = 60;

/** A square of the map. `x`, `y`, and `size` are integer coordinates. Large roads come in the tier `main`. */
export type StreetCell = {
  tier: 'main' | 'local';
  x: number;
  y: number;
  size: number;
  data: Blob;
};

export type StreetName = {
  text: string;
  level: number;
  /** Two points on the ground, a little before and after the middle of the name. */
  ends: [Vec3, Vec3];
  /** The length of road that the name has for itself. */
  meters: number;
};

export type StreetLines = {
  /** x, y, z of both ends of each segment in scene units, from the center of the cell. */
  positions: Float32Array<ArrayBuffer>;
  levels: Uint8Array<ArrayBuffer>;
  names: StreetName[];
};

const unitAt = (x: number, y: number) => toUnit(y / SCALE, x / SCALE);

/** The center of a cell in scene units. */
export const centerOf = ({ x, y, size }: Pick<StreetCell, 'x' | 'y' | 'size'>): Vec3 => {
  const [a, b, c] = unitAt(x + size / 2, y + size / 2);
  return [a * GLOBE_RADIUS, b * GLOBE_RADIUS, c * GLOBE_RADIUS];
};

/** Reads the format that scripts/build-streets.mjs writes. */
export async function readStreetPack(pack: Blob): Promise<StreetCell[]> {
  const jsonLength = new DataView(await pack.slice(0, 4).arrayBuffer()).getUint32(0, true);
  const start = 4 + jsonLength;
  const index = JSON.parse(await pack.slice(4, start).text()) as (Omit<StreetCell, 'data'> & {
    offset: number;
    length: number;
  })[];
  return index.map(({ tier, x, y, size, offset, length }) => ({
    tier,
    x,
    y,
    size,
    data: pack.slice(start + offset, start + offset + length),
  }));
}

function placeNames(text: string, level: number, points: number[][]): StreetName[] {
  const meterX = (EARTH_RADIUS_KM * 1000 * RAD * Math.cos((points[0][1] / SCALE) * RAD)) / SCALE;
  const meterY = (EARTH_RADIUS_KM * 1000 * RAD) / SCALE;
  const travelled = [0];
  for (let i = 1; i < points.length; i++) {
    const [dx, dy] = [points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]];
    travelled.push(travelled[i - 1] + Math.hypot(dx * meterX, dy * meterY));
  }
  const length = travelled.at(-1)!;
  const pointAt = (meters: number): Vec3 => {
    const wanted = Math.min(length, Math.max(0, meters));
    const i = Math.max(
      1,
      travelled.findIndex((value) => value >= wanted),
    );
    const f = (wanted - travelled[i - 1]) / (travelled[i] - travelled[i - 1] || 1);
    const [a, b] = [points[i - 1], points[i]];
    return unitAt(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f);
  };
  const count = Math.max(1, Math.floor(length / NAME_EVERY_METERS));
  return Array.from({ length: count }, (_, i) => {
    const middle = ((i + 0.5) * length) / count;
    const ends: [Vec3, Vec3] = [
      pointAt(middle - NAME_REACH_METERS),
      pointAt(middle + NAME_REACH_METERS),
    ];
    return { text, level, ends, meters: length / count };
  });
}

/** Expects the unzipped bytes of a cell. */
export function decodeStreets(
  bytes: Uint8Array,
  cell: Pick<StreetCell, 'x' | 'y' | 'size'>,
): StreetLines {
  let at = 0;
  const number = () => {
    let [value, factor] = [0, 1];
    for (;;) {
      const byte = bytes[at++];
      value += (byte & 127) * factor;
      if (byte < 128) return value;
      factor *= 128;
    }
  };
  const signed = () => {
    const value = number();
    return value % 2 ? -(value + 1) / 2 : value / 2;
  };
  const jsonLength = number();
  const texts = JSON.parse(
    new TextDecoder().decode(bytes.subarray(at, at + jsonLength)),
  ) as string[];
  at += jsonLength;

  const center = centerOf(cell);
  const positions: number[] = [];
  const levels: number[] = [];
  const names: StreetName[] = [];
  while (at < bytes.length) {
    const level = number();
    const nameIndex = number();
    const count = number();
    let [x, y] = [cell.x, cell.y];
    const points: number[][] = [];
    let previous: number[] = [];
    for (let i = 0; i < count; i++) {
      x += signed();
      y += signed();
      points.push([x, y]);
      const next = unitAt(x, y).map((value, k) => value * GLOBE_RADIUS - center[k]);
      if (i > 0) {
        positions.push(...previous, ...next);
        levels.push(level);
      }
      previous = next;
    }
    if (nameIndex > 0) names.push(...placeNames(texts[nameIndex - 1], level, points));
  }
  return { positions: Float32Array.from(positions), levels: Uint8Array.from(levels), names };
}

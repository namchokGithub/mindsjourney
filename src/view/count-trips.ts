import { EARTH_RADIUS_KM } from '@/domain/geo';

/** Trips that pass within about this distance of each other count as the same road. */
const CELL_KM = 0.5;
const CELLS_PER_RADIUS = EARTH_RADIUS_KM / CELL_KM;
const KEY_BASE = 2 * CELLS_PER_RADIUS + 2;
/** Long segments are sampled, not walked, so that flights stay cheap. */
const MAX_SAMPLES = 16;

type Segments = {
  positions: Float32Array;
  /** Index of the leg that each segment belongs to, in ascending order. */
  legs: Uint32Array;
};

/** Cells of a cube grid around the globe that the segment passes. Height is ignored. */
function cellsOf(positions: Float32Array, index: number): number[] {
  const [x1, y1, z1, x2, y2, z2] = positions.subarray(index * 6, index * 6 + 6);
  const radius = Math.hypot(x1, y1, z1);
  const cells = (Math.hypot(x2 - x1, y2 - y1, z2 - z1) / radius) * CELLS_PER_RADIUS;
  const samples = Math.min(MAX_SAMPLES, Math.max(1, Math.ceil(cells)));
  return Array.from({ length: samples }, (_, i) => {
    const f = (i + 0.5) / samples;
    const point = [x1 + (x2 - x1) * f, y1 + (y2 - y1) * f, z1 + (z2 - z1) * f];
    const scale = CELLS_PER_RADIUS / Math.hypot(...point);
    const [x, y, z] = point.map((value) => Math.floor(value * scale + CELLS_PER_RADIUS));
    return (x * KEY_BASE + y) * KEY_BASE + z;
  });
}

/** For each segment of each set, the average number of trips along it. One trip counts once. */
export function countTrips(sets: Segments[]): Float32Array[] {
  const cells = new Map<number, { trips: number; lastLeg: number }>();
  const next = sets.map(() => 0);
  const legCount = Math.max(0, ...sets.map(({ legs }) => (legs.at(-1) ?? -1) + 1));
  for (let leg = 0; leg < legCount; leg++) {
    sets.forEach(({ positions, legs }, s) => {
      for (; legs[next[s]] === leg; next[s]++) {
        for (const key of cellsOf(positions, next[s])) {
          const cell = cells.get(key);
          if (!cell) cells.set(key, { trips: 1, lastLeg: leg });
          else if (cell.lastLeg !== leg) {
            cell.trips++;
            cell.lastLeg = leg;
          }
        }
      }
    });
  }
  return sets.map(({ positions, legs }) =>
    Float32Array.from(legs, (_, i) => {
      const keys = cellsOf(positions, i);
      return keys.reduce((sum, key) => sum + cells.get(key)!.trips, 0) / keys.length;
    }),
  );
}

import { type Vec3, EARTH_RADIUS_KM, toUnit } from '@/domain/geo';
import type { PlaceSummary } from './types';

/** Places that are too close together to draw apart. A place on its own is a cluster of one. */
export type Cluster = {
  /** The most visited member. The cluster is drawn there, so it does not float between places. */
  place: PlaceSummary;
  members: PlaceSummary[];
};

const NEIGHBORS = [-1, 0, 1];
/** Keeps the cell numbers positive and the keys below the largest safe integer. */
const MAX_CELLS = 100_000;

/**
 * Joins places within `reachKm` of a more visited place. The result depends on the zoom but not on
 * the position of the camera, so nothing changes while the map moves sideways. `apartKey` names a
 * place that always stands alone.
 */
export function clusterPlaces(
  places: PlaceSummary[],
  reachKm: number,
  apartKey: string | null = null,
): Cluster[] {
  const reach = Math.max(reachKm / EARTH_RADIUS_KM, 2 / (MAX_CELLS - 4));
  const ordered = [...places].sort((a, b) => b.visits - a.visits);
  const units = ordered.map(({ at }) => toUnit(at.lat, at.lng));
  const cellOf = (value: number) => Math.floor((value + 1) / reach) + 1;
  const keyOf = (x: number, y: number, z: number) => (x * MAX_CELLS + y) * MAX_CELLS + z;

  const cells = new Map<number, number[]>();
  units.forEach(([x, y, z], i) => {
    if (ordered[i].placeKey === apartKey) return;
    const key = keyOf(cellOf(x), cellOf(y), cellOf(z));
    const cell = cells.get(key);
    if (cell) cell.push(i);
    else cells.set(key, [i]);
  });

  const isTaken = new Uint8Array(ordered.length);
  const near = ([x, y, z]: Vec3): number[] => {
    const found: number[] = [];
    for (const dx of NEIGHBORS)
      for (const dy of NEIGHBORS)
        for (const dz of NEIGHBORS)
          for (const i of cells.get(keyOf(cellOf(x) + dx, cellOf(y) + dy, cellOf(z) + dz)) ?? []) {
            const [ox, oy, oz] = units[i];
            if (!isTaken[i] && Math.hypot(ox - x, oy - y, oz - z) <= reachKm / EARTH_RADIUS_KM)
              found.push(i);
          }
    return found.sort((a, b) => a - b);
  };

  const clusters: Cluster[] = [];
  ordered.forEach((place, i) => {
    if (isTaken[i]) return;
    isTaken[i] = 1;
    const others = place.placeKey === apartKey ? [] : near(units[i]);
    for (const other of others) isTaken[other] = 1;
    clusters.push({ place, members: [place, ...others.map((other) => ordered[other])] });
  });
  return clusters;
}

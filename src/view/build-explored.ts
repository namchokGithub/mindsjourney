import { type Vec3, EARTH_RADIUS_KM, GLOBE_RADIUS, toLatLng, toUnit } from '@/domain/geo';
import { type LatLng, TRANSPORT_MODES } from '@/domain/types';
import type { Explored, JourneyItem, PlaceSummary, SegmentSet } from './types';

/** The user has seen everything within this distance of the route. */
export const EXPLORED_RADIUS_KM = 0.5;
const CELL_KM = 0.25;
const ROWS = Math.round((Math.PI * EARTH_RADIUS_KM) / CELL_KM);
const ROW_KM = (Math.PI * EARTH_RADIUS_KM) / ROWS;
/** More than any row has, so that row and column fit in one number. */
const KEY_BASE = 2 * ROWS + 1;
const FLIGHT = TRANSPORT_MODES.indexOf('flight');

/** Cells of a row keep about the same width in km at every latitude. */
const columnsOf = (row: number) =>
  Math.max(1, Math.round(2 * ROWS * Math.sin((Math.PI * (row + 0.5)) / ROWS)));

/** Adds every cell whose center is within reach of the point. */
function addDisk(seen: Set<number>, point: Vec3) {
  const { lat, lng } = toLatLng(point);
  const y = ((lat + 90) / 180) * ROWS - 0.5;
  const reach = EXPLORED_RADIUS_KM / ROW_KM;
  const last = Math.min(ROWS - 1, y + reach);
  for (let row = Math.max(0, Math.ceil(y - reach)); row <= last; row++) {
    const columns = columnsOf(row);
    const x = ((lng + 180) / 360) * columns - 0.5;
    const halfWidth = Math.sqrt(reach ** 2 - (row - y) ** 2);
    for (let column = Math.ceil(x - halfWidth); column <= x + halfWidth; column++) {
      seen.add(row * KEY_BASE + ((column + columns) % columns));
    }
  }
}

/** Area within `EXPLORED_RADIUS_KM` of the lines. Overlapping lines count once. */
function measureKm2(positions: ArrayLike<number>): number {
  const seen = new Set<number>();
  for (let i = 0; i < positions.length; i += 6) {
    const a: Vec3 = [positions[i], positions[i + 1], positions[i + 2]];
    const b: Vec3 = [positions[i + 3], positions[i + 4], positions[i + 5]];
    const km = (Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / GLOBE_RADIUS) * EARTH_RADIUS_KM;
    const steps = Math.ceil(km / CELL_KM);
    addDisk(seen, a);
    // Lines are at most 25 km long, so the straight way stays on the ground.
    for (let step = 1; step <= steps; step++) {
      const f = step / steps;
      addDisk(seen, [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]);
    }
  }
  return seen.size * ROW_KM ** 2;
}

/**
 * Recorded routes on the ground, places, and both ends of every trip. Flights and estimated routes
 * do not count, because nobody was on the ground there or nobody knows the way.
 */
export function buildExplored(
  recorded: SegmentSet,
  items: JourneyItem[],
  places: PlaceSummary[],
): Explored {
  const lines: { at: number[]; start: number; end: number }[] = [];
  recorded.modes.forEach((mode, i) => {
    if (mode === FLIGHT) return;
    lines.push({
      at: [...recorded.positions.subarray(i * 6, i * 6 + 6)],
      start: recorded.starts[i],
      end: recorded.ends[i],
    });
  });
  const addPoint = ({ lat, lng }: LatLng, time: number) => {
    const point = toUnit(lat, lng).map((value) => value * GLOBE_RADIUS);
    lines.push({ at: [...point, ...point], start: time, end: time });
  };
  for (const place of places) addPoint(place.at, place.firstVisit);
  for (const item of items) {
    if (item.kind !== 'leg') continue;
    addPoint(item.from.at, item.start);
    addPoint(item.to.at, item.end);
  }
  const positions = Float32Array.from(lines.flatMap(({ at }) => at));
  return {
    positions,
    starts: Float64Array.from(lines, ({ start }) => start),
    ends: Float64Array.from(lines, ({ end }) => end),
    km2: measureKm2(positions),
  };
}

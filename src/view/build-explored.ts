import { type Vec3, EARTH_RADIUS_KM, GLOBE_RADIUS, toLatLng, toUnit } from '@/domain/geo';
import { HOUR_MS } from '@/domain/time';
import { type LatLng, TRANSPORT_MODES } from '@/domain/types';
import type { Explored, JourneyItem, PlaceSummary, SegmentSet } from './types';

/** The user has seen at least everything within this distance of a route or a place. */
export const EXPLORED_RADIUS_KM = 0.5;
const MAX_STAY_RADIUS_KM = 2;
const MAX_ROUTE_RADIUS_KM = 1.5;

/** The area around a place grows with the hours spent there: 1.1 km after 8 hours, 2 km after 30. */
const stayRadiusKm = (milliseconds: number) =>
  Math.min(MAX_STAY_RADIUS_KM, EXPLORED_RADIUS_KM * Math.sqrt(1 + milliseconds / HOUR_MS / 2));

/** One or two trips do not widen a road. Eight make it 1 km to each side, and 18 make it 1.5 km. */
const routeRadiusKm = (trips: number) =>
  Math.min(MAX_ROUTE_RADIUS_KM, EXPLORED_RADIUS_KM * Math.sqrt(Math.max(1, trips / 2)));

type GroundLine = {
  at: number[];
  start: number;
  end: number;
  /** Reach at the start and at the end of that time. */
  radiiKm: [number, number];
};

const CELL_KM = 0.25;
const ROWS = Math.round((Math.PI * EARTH_RADIUS_KM) / CELL_KM);
const ROW_KM = (Math.PI * EARTH_RADIUS_KM) / ROWS;
/** More than any row has, so that row and column fit in one number. */
const KEY_BASE = 2 * ROWS + 1;
const FLIGHT = TRANSPORT_MODES.indexOf('flight');

/** Cells of a row keep about the same width in km at every latitude. */
const columnsOf = (row: number) =>
  Math.max(1, Math.round(2 * ROWS * Math.sin((Math.PI * (row + 0.5)) / ROWS)));

function cellOf(point: Vec3): number {
  const { lat, lng } = toLatLng(point);
  const row = Math.min(ROWS - 1, Math.floor(((lat + 90) / 180) * ROWS));
  const columns = columnsOf(row);
  return row * KEY_BASE + (Math.floor(((lng + 180) / 360) * columns) % columns);
}

/** Calls back for every cell whose center is within reach of the point. */
function eachCell(point: Vec3, radiusKm: number, callback: (cell: number) => void) {
  const { lat, lng } = toLatLng(point);
  const y = ((lat + 90) / 180) * ROWS - 0.5;
  const reach = radiusKm / ROW_KM;
  const last = Math.min(ROWS - 1, y + reach);
  for (let row = Math.max(0, Math.ceil(y - reach)); row <= last; row++) {
    const columns = columnsOf(row);
    const x = ((lng + 180) / 360) * columns - 0.5;
    const halfWidth = Math.sqrt(reach ** 2 - (row - y) ** 2);
    for (let column = Math.ceil(x - halfWidth); column <= x + halfWidth; column++) {
      callback(row * KEY_BASE + ((column + columns) % columns));
    }
  }
}

/** Covers everything within reach of the lines with disks. */
function eachDisk(lines: GroundLine[], paint: (point: Vec3, radiusKm: number) => void) {
  /** The largest wide disk around each cell. A road with many trips would paint them again each time. */
  const painted = new Map<number, number>();
  const addDisk = (point: Vec3, radiusKm: number) => {
    if (radiusKm > EXPLORED_RADIUS_KM) {
      const cell = cellOf(point);
      if ((painted.get(cell) ?? 0) >= radiusKm) return;
      painted.set(cell, radiusKm);
    }
    paint(point, radiusKm);
  };
  for (const { at, radiiKm } of lines) {
    const radiusKm = radiiKm[1];
    const a: Vec3 = [at[0], at[1], at[2]];
    const b: Vec3 = [at[3], at[4], at[5]];
    const km = (Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / GLOBE_RADIUS) * EARTH_RADIUS_KM;
    const steps = Math.ceil(km / (radiusKm / 2));
    addDisk(a, radiusKm);
    // Lines are at most 25 km long, so the straight way stays on the ground.
    for (let step = 1; step <= steps; step++) {
      const f = step / steps;
      addDisk(
        [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f],
        radiusKm,
      );
    }
  }
}

/** Area within reach of the lines but not of `except`. Overlapping lines count once. */
export function measureKm2(lines: GroundLine[], except: GroundLine[] = []): number {
  const seen = new Set<number>();
  eachDisk(lines, (point, radiusKm) => eachCell(point, radiusKm, (cell) => seen.add(cell)));
  eachDisk(except, (point, radiusKm) => eachCell(point, radiusKm, (cell) => seen.delete(cell)));
  return seen.size * ROW_KM ** 2;
}

type GroundItem =
  | Pick<JourneyItem & { kind: 'visit' }, 'kind' | 'placeKey' | 'start' | 'end'>
  | { kind: 'leg'; start: number; end: number; from: { at: LatLng }; to: { at: LatLng } };

/**
 * Recorded routes on the ground, places, and both ends of every trip. Flights and estimated routes
 * do not count, because nobody was on the ground there or nobody knows the way. Long stays and roads
 * with many trips reach further.
 *
 * Items that do not count leave no ground, but they still add to the reach of the ones that do.
 */
export function findGround(
  recorded: SegmentSet,
  items: GroundItem[],
  places: Pick<PlaceSummary, 'placeKey' | 'at'>[],
  counts: (itemIndex: number) => boolean = () => true,
) {
  const routes: GroundLine[] = [];
  recorded.modes.forEach((mode, i) => {
    if (mode === FLIGHT || !counts(recorded.items[i])) return;
    routes.push({
      at: [...recorded.positions.subarray(i * 6, i * 6 + 6)],
      start: recorded.starts[i],
      end: recorded.ends[i],
      radiiKm: [routeRadiusKm(recorded.trips[i]), routeRadiusKm(recorded.trips[i])],
    });
  });
  const pointAt = ({ lat, lng }: LatLng) => {
    const point = toUnit(lat, lng).map((value) => value * GLOBE_RADIUS);
    return [...point, ...point];
  };
  const addTripEnd = (at: LatLng, time: number) =>
    routes.push({
      at: pointAt(at),
      start: time,
      end: time,
      radiiKm: [EXPLORED_RADIUS_KM, EXPLORED_RADIUS_KM],
    });
  const placeAt = new Map(places.map(({ placeKey, at }) => [placeKey, pointAt(at)]));
  const stayed = new Map<string, number>();
  /** One for each visit, because the area of a place grows from visit to visit during playback. */
  const stays: GroundLine[] = [];
  /** The last stay at a place covers the ones before it. */
  const lastStays = new Map<string, GroundLine>();
  const counted = new Set<string>();
  items.forEach((item, i) => {
    if (item.kind === 'leg') {
      if (!counts(i)) return;
      addTripEnd(item.from.at, item.start);
      addTripEnd(item.to.at, item.end);
      return;
    }
    const { placeKey, start, end } = item;
    const before = stayed.get(placeKey) ?? 0;
    const after = before + end - start;
    stayed.set(placeKey, after);
    const stay: GroundLine = {
      at: placeAt.get(placeKey)!,
      start,
      end,
      radiiKm: [stayRadiusKm(before), stayRadiusKm(after)],
    };
    lastStays.set(placeKey, stay);
    if (!counts(i)) return;
    counted.add(placeKey);
    stays.push(stay);
  });
  return {
    /** For the picture. */
    all: [...routes, ...stays],
    /** The same ground with fewer lines. */
    merged: [
      ...routes,
      ...[...lastStays].flatMap(([placeKey, stay]) => (counted.has(placeKey) ? [stay] : [])),
    ],
  };
}

/** `km2` is the area when the lines do not show all of it. */
export function buildExplored(
  recorded: SegmentSet,
  items: JourneyItem[],
  places: PlaceSummary[],
  km2?: number,
): Explored {
  const { all, merged } = findGround(recorded, items, places);
  return {
    positions: Float32Array.from(all.flatMap(({ at }) => at)),
    radiiKm: Float32Array.from(all.flatMap(({ radiiKm }) => radiiKm)),
    starts: Float64Array.from(all, ({ start }) => start),
    ends: Float64Array.from(all, ({ end }) => end),
    km2: km2 ?? measureKm2(merged),
  };
}

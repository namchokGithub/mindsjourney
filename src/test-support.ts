import type { Activity, Dataset, PathBlock, Visit } from '@/domain/types';

/** Synthetic builders for tests. Never put real location data here. */
export const HOUR = 3_600_000;
export const T0 = Date.parse('2024-04-03T00:00:00Z');

export function makeDataset(id: string, end = T0): Dataset {
  return {
    id,
    fileName: `${id}.json`,
    source: 'android',
    importedAt: 0,
    start: T0,
    end,
    counts: { visits: 0, activities: 0, points: 0, skipped: 0 },
  };
}

export function makeVisit(fields: Partial<Visit> = {}): Visit {
  const start = fields.start ?? T0;
  return {
    id: `v${start}-${fields.placeKey ?? 'place'}`,
    datasetIds: ['a'],
    start,
    end: start + HOUR,
    at: { lat: 13.75, lng: 100.5 },
    placeKey: 'place',
    kind: 'other',
    level: 0,
    utcOffsetMinutes: 0,
    countryCode: null,
    nearestCity: null,
    ...fields,
  };
}

export function makeActivity(fields: Partial<Activity> = {}): Activity {
  const start = fields.start ?? T0;
  return {
    id: `a${start}`,
    datasetIds: ['a'],
    start,
    end: start + HOUR,
    from: { lat: 13.75, lng: 100.5 },
    to: { lat: 13.85, lng: 100.6 },
    mode: 'car',
    distanceMeters: 1000,
    utcOffsetMinutes: 0,
    ...fields,
  };
}

/** Each point is minutes after T0, lat, lng. */
export function makeBlock(
  points: [number, number, number][],
  fields: Partial<PathBlock> = {},
): PathBlock {
  return {
    id: `p${points.length}`,
    datasetIds: ['a'],
    start: T0,
    end: T0 + 2 * HOUR,
    times: Float64Array.from(points, ([minutes]) => T0 + minutes * 60_000),
    lats: Float64Array.from(points, ([, lat]) => lat),
    lngs: Float64Array.from(points, ([, , lng]) => lng),
    ...fields,
  };
}

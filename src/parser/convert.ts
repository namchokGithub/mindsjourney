import { MINUTE_MS } from '@/domain/time';
import type { Activity, LatLng, PathBlock, Visit } from '@/domain/types';
import { activitySchema, pointSchema, spanSchema, visitSchema } from './schema';

export type ParsedVisit = Omit<Visit, 'datasetIds' | 'countryCode' | 'nearestCity'>;
export type ParsedActivity = Omit<Activity, 'datasetIds'>;
export type ParsedPathBlock = Omit<PathBlock, 'datasetIds'>;

export type ParsedSegment =
  | { type: 'visit'; visit: ParsedVisit }
  | { type: 'activity'; activity: ParsedActivity }
  | { type: 'path'; block: ParsedPathBlock }
  | { type: 'ignored' }
  | { type: 'malformed' };

const MALFORMED: ParsedSegment = { type: 'malformed' };

const coordinateKey = ({ lat, lng }: LatLng, digits: number) =>
  `${lat.toFixed(digits)},${lng.toFixed(digits)}`;

/** Two 32-bit FNV-1a style hashes. Used only to tell path blocks with the same span apart. */
function hashPoints(times: Float64Array, lats: Float64Array, lngs: Float64Array): string {
  let a = 0x811c9dc5;
  let b = 0x01234567;
  const add = (value: number) => {
    a = Math.imul(a ^ value, 0x01000193);
    b = Math.imul(b ^ value, 0x5bd1e995) ^ (b >>> 13);
  };
  for (let i = 0; i < times.length; i++) {
    add(Math.round(times[i] / 1000) | 0);
    add(Math.round(lats[i] * 1e5));
    add(Math.round(lngs[i] * 1e5));
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}

export function convertSegment(raw: unknown): ParsedSegment {
  if (typeof raw !== 'object' || raw === null) return MALFORMED;
  const segment = raw as Record<string, unknown>;
  const isKnown = 'visit' in segment || 'activity' in segment || 'timelinePath' in segment;
  if (!isKnown) return 'timelineMemory' in segment ? { type: 'ignored' } : MALFORMED;

  const span = spanSchema.safeParse(segment);
  if (!span.success) return MALFORMED;
  const start = span.data.startTime.time;
  const end = span.data.endTime.time;
  const utcOffsetMinutes =
    span.data.startTimeTimezoneUtcOffsetMinutes ?? span.data.startTime.offset;

  if ('visit' in segment) {
    const parsed = visitSchema.safeParse(segment.visit);
    if (!parsed.success) return MALFORMED;
    const { hierarchyLevel: level, topCandidate } = parsed.data;
    const at = topCandidate.placeLocation;
    const placeKey = topCandidate.placeId || topCandidate.placeID || coordinateKey(at, 4);
    const id = ['v', start, end, coordinateKey(at, 5), level, placeKey].join('|');
    return {
      type: 'visit',
      visit: {
        id,
        start,
        end,
        at,
        placeKey,
        kind: topCandidate.semanticType,
        level,
        utcOffsetMinutes,
      },
    };
  }

  if ('activity' in segment) {
    const parsed = activitySchema.safeParse(segment.activity);
    if (!parsed.success) return MALFORMED;
    const { start: from, end: to, distanceMeters, topCandidate } = parsed.data;
    const mode = topCandidate.type;
    const id = [
      'a',
      start,
      end,
      coordinateKey(from, 5),
      coordinateKey(to, 5),
      mode,
      Math.round(distanceMeters),
    ].join('|');
    return {
      type: 'activity',
      activity: { id, start, end, from, to, mode, distanceMeters, utcOffsetMinutes },
    };
  }

  if (!Array.isArray(segment.timelinePath)) return MALFORMED;
  const points: { time: number; at: LatLng }[] = [];
  for (const rawPoint of segment.timelinePath) {
    const parsed = pointSchema.safeParse(rawPoint);
    if (!parsed.success) continue;
    const { time, durationMinutesOffsetFromStartTime: minutes = 0, point } = parsed.data;
    points.push({ time: time ? time.time : start + minutes * MINUTE_MS, at: point });
  }
  if (points.length === 0) return MALFORMED;
  // The sort is stable, so points that share a minute keep their order from the file.
  points.sort((a, b) => a.time - b.time);
  const times = Float64Array.from(points, (point) => point.time);
  const lats = Float64Array.from(points, (point) => point.at.lat);
  const lngs = Float64Array.from(points, (point) => point.at.lng);
  const id = ['p', start, end, times.length, hashPoints(times, lats, lngs)].join('|');
  return { type: 'path', block: { id, start, end, times, lats, lngs } };
}

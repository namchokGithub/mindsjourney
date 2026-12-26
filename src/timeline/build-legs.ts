import { haversineKm } from '@/domain/geo';
import { lowerBound, upperBound } from '@/domain/search';
import { MINUTE_MS } from '@/domain/time';
import type { Activity, Leg, PathBlock, Stretch, StretchKind } from '@/domain/types';

const GAP_MS = 30 * MINUTE_MS;
const GAP_KM = 1;

/** Every path point of the timeline in time order. */
export type PointTrack = { times: Float64Array; lats: Float64Array; lngs: Float64Array };

export function buildTrack(blocks: PathBlock[]): PointTrack {
  const total = blocks.reduce((sum, block) => sum + block.times.length, 0);
  const times = new Float64Array(total);
  const lats = new Float64Array(total);
  const lngs = new Float64Array(total);
  let offset = 0;
  let isSorted = true;
  for (const block of blocks) {
    if (offset > 0 && block.times[0] < times[offset - 1]) isSorted = false;
    times.set(block.times, offset);
    lats.set(block.lats, offset);
    lngs.set(block.lngs, offset);
    offset += block.times.length;
  }
  if (isSorted) return { times, lats, lngs };
  const order = Array.from(times.keys()).sort((a, b) => times[a] - times[b]);
  return {
    times: Float64Array.from(order, (i) => times[i]),
    lats: Float64Array.from(order, (i) => lats[i]),
    lngs: Float64Array.from(order, (i) => lngs[i]),
  };
}

type TimedPoint = { time: number; lat: number; lng: number };

function toStretch(kind: StretchKind, points: TimedPoint[]): Stretch {
  return {
    kind,
    times: Float64Array.from(points, (point) => point.time),
    coords: Float64Array.from(points.flatMap((point) => [point.lat, point.lng])),
  };
}

function buildStretches(activity: Activity, track: PointTrack): Stretch[] {
  const first = lowerBound(track.times, activity.start);
  const last = upperBound(track.times, activity.end);
  const points: TimedPoint[] = [{ time: activity.start, ...activity.from }];
  for (let i = first; i < last; i++) {
    points.push({ time: track.times[i], lat: track.lats[i], lng: track.lngs[i] });
  }
  points.push({ time: activity.end, ...activity.to });
  if (first === last) return [toStretch('estimated', points)];

  const stretches: Stretch[] = [];
  let run = [points[0]];
  let runKind: StretchKind | null = null;
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    const isGap = b.time - a.time > GAP_MS && haversineKm(a, b) > GAP_KM;
    const kind: StretchKind = isGap ? 'estimated' : 'recorded';
    if (runKind !== null && kind !== runKind) {
      stretches.push(toStretch(runKind, run));
      run = [a];
    }
    runKind = kind;
    run.push(b);
  }
  stretches.push(toStretch(runKind!, run));
  return stretches;
}

export function buildLegs(activities: Activity[], track: PointTrack): Leg[] {
  return activities.map((activity) => ({
    activityId: activity.id,
    mode: activity.mode,
    start: activity.start,
    end: activity.end,
    distanceMeters: activity.distanceMeters,
    utcOffsetMinutes: activity.utcOffsetMinutes,
    stretches: buildStretches(activity, track),
  }));
}

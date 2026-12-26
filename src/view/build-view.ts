import { type Cap, capOf, mergeCaps, toUnit } from '@/domain/geo';
import { inRange, localDay } from '@/domain/time';
import type { DayRange, Leg, Timeline, TransportMode, Visit } from '@/domain/types';
import { computeStatistics } from '@/statistics/compute-statistics';
import { type PointTrack, buildLegs } from '@/timeline/build-legs';
import { buildSchedule } from '@/timeline/build-schedule';
import { buildSegments } from './build-segments';
import type { JourneyItem, JourneyView, PlaceSummary } from './types';

export const DEFAULT_RANGE_DAYS = 30;

export function findExtent({ visits, activities }: Timeline): DayRange | null {
  let fromDay = Infinity;
  let toDay = -Infinity;
  for (const record of [visits, activities].flat()) {
    const day = localDay(record.start, record.utcOffsetMinutes);
    fromDay = Math.min(fromDay, day);
    toDay = Math.max(toDay, day);
  }
  return fromDay <= toDay ? { fromDay, toDay } : null;
}

export function lastDays(extent: DayRange, days: number): DayRange {
  return { fromDay: Math.max(extent.fromDay, extent.toDay - days + 1), toDay: extent.toDay };
}

function legCap(leg: Leg): Cap {
  const points = leg.stretches.flatMap(({ coords }) =>
    Array.from({ length: coords.length / 2 }, (_, i) => toUnit(coords[i * 2], coords[i * 2 + 1])),
  );
  return capOf(points)!;
}

function summarizePlaces(visits: Visit[]): PlaceSummary[] {
  const places = new Map<string, PlaceSummary>();
  for (const visit of visits) {
    const place = places.get(visit.placeKey);
    if (place) {
      place.visits++;
      place.milliseconds += visit.end - visit.start;
      if (visit.kind !== 'other') place.kind = visit.kind;
      continue;
    }
    places.set(visit.placeKey, {
      placeKey: visit.placeKey,
      at: visit.at,
      kind: visit.kind,
      countryCode: visit.countryCode,
      nearestCity: visit.nearestCity,
      visits: 1,
      milliseconds: visit.end - visit.start,
      firstVisit: visit.start,
    });
  }
  return [...places.values()];
}

/** Expects a resolved timeline and the track of its path blocks. */
export function buildView(
  timeline: Timeline,
  track: PointTrack,
  range: DayRange,
  hiddenModes: TransportMode[],
): JourneyView {
  const visits = timeline.visits.filter(
    (visit) => visit.level === 0 && inRange(range, visit.start, visit.utcOffsetMinutes),
  );
  const activities = timeline.activities.filter(
    (activity) =>
      !hiddenModes.includes(activity.mode) &&
      inRange(range, activity.start, activity.utcOffsetMinutes),
  );
  const legs = buildLegs(activities, track);
  const entries = [
    ...legs.map((leg) => ({
      kind: 'leg' as const,
      start: leg.start,
      end: leg.end,
      distanceMeters: leg.distanceMeters,
      item: {
        kind: 'leg',
        mode: leg.mode,
        utcOffsetMinutes: leg.utcOffsetMinutes,
        cap: legCap(leg),
      } satisfies JourneyItem,
    })),
    ...visits.map((visit) => ({
      kind: 'visit' as const,
      start: visit.start,
      end: visit.end,
      distanceMeters: 0,
      item: {
        kind: 'visit',
        mode: null,
        utcOffsetMinutes: visit.utcOffsetMinutes,
        cap: { center: toUnit(visit.at.lat, visit.at.lng), radius: 0 },
      } satisfies JourneyItem,
    })),
  ].sort((a, b) => a.start - b.start || a.end - b.end);
  const items = entries.map((entry) => entry.item);
  const { recorded, estimated } = buildSegments(legs);

  return {
    range,
    recorded,
    estimated,
    maxTrips: [recorded, estimated].reduce(
      (max, { trips }) => trips.reduce((a, b) => Math.max(a, b), max),
      1,
    ),
    schedule: buildSchedule(entries),
    items,
    places: summarizePlaces(visits),
    statistics: computeStatistics(timeline, range),
    bounds: items.reduce<Cap | null>(
      (cap, item) => (cap ? mergeCaps(cap, item.cap) : item.cap),
      null,
    ),
  };
}

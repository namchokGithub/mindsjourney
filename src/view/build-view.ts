import { type Cap, capOf, haversineKm, mergeCaps, toUnit } from '@/domain/geo';
import { inRange, localDay } from '@/domain/time';
import type { DayRange, LatLng, Leg, Timeline, TransportMode, Visit } from '@/domain/types';
import { computeStatistics } from '@/statistics/compute-statistics';
import { type PointTrack, buildLegs } from '@/timeline/build-legs';
import { buildSchedule } from '@/timeline/build-schedule';
import { buildExplored } from './build-explored';
import { buildFlows } from './build-flows';
import { buildSegments } from './build-segments';
import type { JourneyItem, JourneyView, LegEnd, PlaceSummary } from './types';

export const DEFAULT_RANGE_DAYS = 30;
/** Large places such as airports have their center far from where a trip starts. */
const MAX_LEG_END_KM = 2;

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

export function summarizePlaces(visits: Visit[]): PlaceSummary[] {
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

function findPrivatePlaces(visits: Visit[]): JourneyView['privatePlaces'] {
  const places = new Map<string, LatLng>();
  for (const { placeKey, kind, at } of visits) {
    if (kind !== 'other' && !places.has(placeKey)) places.set(placeKey, at);
  }
  return [...places].map(([placeKey, at]) => ({ placeKey, at }));
}

/** Names both ends of each leg after the visit next to it, unless that visit is somewhere else. */
export function linkLegEnds(items: JourneyItem[], places: PlaceSummary[]) {
  const placeAt = new Map(places.map(({ placeKey, at }) => [placeKey, at]));
  const link = (end: LegEnd, neighbor: JourneyItem | undefined) => {
    if (neighbor?.kind !== 'visit') return;
    if (haversineKm(end.at, placeAt.get(neighbor.placeKey)!) <= MAX_LEG_END_KM)
      end.placeKey = neighbor.placeKey;
  };
  items.forEach((item, i) => {
    if (item.kind !== 'leg') return;
    link(item.from, items[i - 1]);
    link(item.to, items[i + 1]);
  });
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
  const legItems = legs.map((leg, i): JourneyItem => ({
    kind: 'leg',
    mode: leg.mode,
    start: leg.start,
    end: leg.end,
    utcOffsetMinutes: leg.utcOffsetMinutes,
    distanceMeters: leg.distanceMeters,
    cap: legCap(leg),
    from: { at: activities[i].from, placeKey: null },
    to: { at: activities[i].to, placeKey: null },
  }));
  const items = [
    ...legItems,
    ...visits.map((visit): JourneyItem => ({
      kind: 'visit',
      placeKey: visit.placeKey,
      start: visit.start,
      end: visit.end,
      utcOffsetMinutes: visit.utcOffsetMinutes,
      cap: { center: toUnit(visit.at.lat, visit.at.lng), radius: 0 },
    })),
  ].sort((a, b) => a.start - b.start || a.end - b.end);
  const places = summarizePlaces(visits);
  linkLegEnds(items, places);
  const indexOf = new Map(items.map((item, i) => [item, i]));
  const { recorded, estimated } = buildSegments(
    legs,
    legItems.map((item) => indexOf.get(item)!),
  );

  return {
    range,
    recorded,
    estimated,
    maxTrips: [recorded, estimated].reduce(
      (max, { trips }) => trips.reduce((a, b) => Math.max(a, b), max),
      1,
    ),
    schedule: buildSchedule(items.map((item) => ({ distanceMeters: 0, ...item }))),
    items,
    places,
    maxPlaceMilliseconds: places.reduce((max, place) => Math.max(max, place.milliseconds), 0),
    explored: buildExplored(recorded, items, places),
    flows: buildFlows(items, places),
    statistics: computeStatistics(timeline, range),
    bounds: items.reduce<Cap | null>(
      (cap, item) => (cap ? mergeCaps(cap, item.cap) : item.cap),
      null,
    ),
    privatePlaces: findPrivatePlaces(timeline.visits),
  };
}

import { type Cap, EARTH_RADIUS_KM, capOf, haversineKm, mergeCaps, toUnit } from '@/domain/geo';
import { type PrivatePlace, HIDDEN_KM } from '@/domain/hidden-ground';
import { inRange, localDay } from '@/domain/time';
import type { DayRange, LatLng, Leg, Timeline, TransportMode, Visit } from '@/domain/types';
import { computeStatistics } from '@/statistics/compute-statistics';
import { type PointTrack, buildLegs } from '@/timeline/build-legs';
import { buildSchedule } from '@/timeline/build-schedule';
import { buildExplored, findGround, measureKm2 } from './build-explored';
import { buildFlows } from './build-flows';
import { buildSegments } from './build-segments';
import { hiddenCenterAt, hideLegs } from './hide-legs';
import type { JourneyItem, JourneyView, LegEnd, PlaceSummary } from './types';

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

/** Null for a leg that is hidden from start to end. */
function legCap(leg: Leg): Cap | null {
  const points = leg.stretches.flatMap(({ coords }) =>
    Array.from({ length: coords.length / 2 }, (_, i) => toUnit(coords[i * 2], coords[i * 2 + 1])),
  );
  return capOf(points);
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

/** Home and work. The oldest comes first, so that a new export does not change the order. */
export function findPrivatePlaces(visits: Visit[]): PrivatePlace[] {
  const places = new Map<string, LatLng>();
  const own = visits.filter(({ kind }) => kind !== 'other').sort((a, b) => a.start - b.start);
  for (const { placeKey, at } of own) if (!places.has(placeKey)) places.set(placeKey, at);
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

/** Moves every place and trip end in a hidden circle to its middle. */
export function hideEnds(items: JourneyItem[], places: PlaceSummary[], centers: LatLng[]) {
  const hide = (at: LatLng) => hiddenCenterAt(at, centers) ?? at;
  for (const place of places) {
    const center = hiddenCenterAt(place.at, centers);
    if (center) Object.assign(place, { at: center, isHidden: true });
  }
  for (const item of items) {
    if (item.kind !== 'leg') continue;
    item.from.at = hide(item.from.at);
    item.to.at = hide(item.to.at);
  }
}

/** What may not show on the map. The centers are known also while nothing is hidden. */
export type Hiding = { isOn: boolean; centers: LatLng[] };

const HIDDEN_RADIUS = HIDDEN_KM / EARTH_RADIUS_KM;

/**
 * Expects a resolved timeline and the track of its path blocks.
 *
 * Hiding changes only what the globe draws. Everything in a hidden circle moves to its middle, and
 * the routes end at its edge. The items, their names, and the statistics stay the same.
 */
export function buildView(
  timeline: Timeline,
  track: PointTrack,
  range: DayRange,
  hiddenModes: TransportMode[],
  hiding: Hiding = { isOn: false, centers: [] },
): JourneyView {
  const visits = timeline.visits.filter(
    (visit) => visit.level === 0 && inRange(range, visit.start, visit.utcOffsetMinutes),
  );
  const activities = timeline.activities.filter(
    (activity) =>
      !hiddenModes.includes(activity.mode) &&
      inRange(range, activity.start, activity.utcOffsetMinutes),
  );
  const hidden = hiding.isOn ? hiding.centers : [];
  const wholeLegs = buildLegs(activities, track);
  const legs = hideLegs(wholeLegs, hidden);
  const hiddenCap = (at: LatLng): Cap => {
    const { lat, lng } = hiddenCenterAt(at, hidden) ?? at;
    return { center: toUnit(lat, lng), radius: HIDDEN_RADIUS };
  };
  const legItems = legs.map((leg, i): JourneyItem => ({
    kind: 'leg',
    mode: leg.mode,
    start: leg.start,
    end: leg.end,
    utcOffsetMinutes: leg.utcOffsetMinutes,
    distanceMeters: leg.distanceMeters,
    cap: legCap(leg) ?? hiddenCap(activities[i].from),
    from: { at: activities[i].from, placeKey: null },
    to: { at: activities[i].to, placeKey: null },
  }));
  const items = [
    ...legItems,
    ...visits.map((visit): JourneyItem => {
      const center = hiddenCenterAt(visit.at, hidden);
      const { lat, lng } = center ?? visit.at;
      return {
        kind: 'visit',
        placeKey: visit.placeKey,
        start: visit.start,
        end: visit.end,
        utcOffsetMinutes: visit.utcOffsetMinutes,
        cap: { center: toUnit(lat, lng), radius: center ? HIDDEN_RADIUS : 0 },
        isHidden: center !== null,
      };
    }),
  ].sort((a, b) => a.start - b.start || a.end - b.end);
  const places = summarizePlaces(visits);
  linkLegEnds(items, places);
  const indexOf = new Map(items.map((item, i) => [item, i]));
  const itemOf = legItems.map((item) => indexOf.get(item)!);
  const { recorded, estimated } = buildSegments(legs, itemOf);
  const km2 =
    hidden.length > 0
      ? measureKm2(findGround(buildSegments(wholeLegs, itemOf).recorded, items, places).merged)
      : undefined;
  // Only now, because the links and the explored area depend on the real positions.
  hideEnds(items, places, hidden);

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
    maxPlaceMilliseconds: places.reduce(
      (max, { isHidden, milliseconds }) => (isHidden ? max : Math.max(max, milliseconds)),
      0,
    ),
    explored: buildExplored(recorded, items, places, km2),
    flows: buildFlows(items, places),
    statistics: computeStatistics(timeline, range),
    bounds: items.reduce<Cap | null>(
      (cap, item) => (cap ? mergeCaps(cap, item.cap) : item.cap),
      null,
    ),
    isHiding: hiding.isOn,
    hiddenCenters: hiding.centers,
  };
}

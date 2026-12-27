import { haversineKm, toLatLng } from '@/domain/geo';
import { localDay } from '@/domain/time';
import { type EpochMs, type LatLng, TRANSPORT_MODES, type TransportMode } from '@/domain/types';
import type { TripRange } from '@/view/store';
import { findTrips } from '@/view/trips';
import type { JourneyItem, JourneyView, PlaceSummary, SegmentSet } from '@/view/types';

/** `points` holds longitude, latitude pairs, with one time each. */
export type RouteLine = {
  isEstimated: boolean;
  mode: TransportMode;
  points: [number, number][];
  times: EpochMs[];
};

/** What a card shows: the items of a trip, an area, or the whole date range. */
export type Subject = {
  items: JourneyItem[];
  lines: RouteLine[];
  stops: LatLng[];
  /** Longest way first. */
  modes: TransportMode[];
};

export type Figures = {
  meters: number;
  milliseconds: number;
  days: number;
  trips: number;
  places: number;
  countries: number;
};

const AREA_KM = 50;
/** The busiest place is one of the most visited ones, so the others need no check. */
const AREA_CANDIDATES = 50;
const MAX_STOPS = 9;

/** The place with the most visits around it. The area reaches `AREA_KM` from there. */
export function findBusiestPlace(places: PlaceSummary[]): PlaceSummary | null {
  let best: PlaceSummary | null = null;
  let most = 0;
  const candidates = [...places].sort((a, b) => b.visits - a.visits).slice(0, AREA_CANDIDATES);
  for (const candidate of candidates) {
    const visits = places.reduce(
      (sum, { at, visits }) => (haversineKm(candidate.at, at) <= AREA_KM ? sum + visits : sum),
      0,
    );
    if (visits > most) [best, most] = [candidate, visits];
  }
  return best;
}

function collectLines(set: SegmentSet, isEstimated: boolean, isShown: boolean[]): RouteLine[] {
  const lines: RouteLine[] = [];
  const { positions, items, modes, starts, ends } = set;
  const pointAt = (at: number): [number, number] => {
    const { lat, lng } = toLatLng([positions[at], positions[at + 1], positions[at + 2]]);
    return [lng, lat];
  };
  let line: RouteLine | null = null;
  for (let i = 0; i < items.length; i++) {
    if (!isShown[items[i]]) {
      line = null;
      continue;
    }
    const at = i * 6;
    const continues =
      line !== null &&
      items[i] === items[i - 1] &&
      [0, 1, 2].every((axis) => positions[at + axis] === positions[at - 3 + axis]);
    if (!line || !continues) {
      line = {
        isEstimated,
        mode: TRANSPORT_MODES[modes[i]],
        points: [pointAt(at)],
        times: [starts[i]],
      };
      lines.push(line);
    }
    line.points.push(pointAt(at + 3));
    line.times.push(ends[i]);
  }
  return lines;
}

/** The places with the longest stays, in the order of the first visit. */
function findStops(items: JourneyItem[], placeAt: ReadonlyMap<string, LatLng>): LatLng[] {
  const stays = new Map<string, number>();
  for (const item of items) {
    if (item.kind === 'visit')
      stays.set(item.placeKey, (stays.get(item.placeKey) ?? 0) + item.end - item.start);
  }
  const longest = new Set(
    [...stays]
      .sort((a, b) => b[1] - a[1])
      .slice(0, MAX_STOPS)
      .map(([placeKey]) => placeKey),
  );
  return [...stays.keys()].filter((key) => longest.has(key)).map((key) => placeAt.get(key)!);
}

function findModes(items: JourneyItem[]): TransportMode[] {
  const meters = new Map<TransportMode, number>();
  for (const item of items) {
    if (item.kind === 'leg')
      meters.set(item.mode, (meters.get(item.mode) ?? 0) + item.distanceMeters);
  }
  return [...meters].sort((a, b) => b[1] - a[1]).map(([mode]) => mode);
}

export function selectSubject(
  view: JourneyView,
  { trip, around }: { trip: TripRange | null; around: LatLng | null },
): Subject {
  const placeAt = new Map(view.places.map(({ placeKey, at }) => [placeKey, at]));
  const isNear = (at: LatLng) => !around || haversineKm(around, at) <= AREA_KM;
  const isShown = view.items.map((item, i) => {
    if (trip) return i >= trip.first && i <= trip.last;
    if (item.kind === 'visit') return isNear(placeAt.get(item.placeKey)!);
    return isNear(item.from.at) && isNear(item.to.at);
  });
  const items = view.items.filter((_, i) => isShown[i]);
  const ends = items.flatMap((item) => (item.kind === 'leg' ? [item.from.at, item.to.at] : []));
  return {
    items,
    lines: [
      ...collectLines(view.recorded, false, isShown),
      ...collectLines(view.estimated, true, isShown),
    ],
    modes: findModes(items),
    stops: trip ? [ends[0], ends[ends.length - 1]] : findStops(items, placeAt),
  };
}

export function computeFigures(view: JourneyView, items: JourneyItem[]): Figures {
  const visits = items.filter((item) => item.kind === 'visit');
  const legs = items.filter((item) => item.kind === 'leg');
  const placeKeys = new Set(visits.map(({ placeKey }) => placeKey));
  const countries = view.places.flatMap(({ placeKey, countryCode }) =>
    placeKeys.has(placeKey) && countryCode ? [countryCode] : [],
  );
  return {
    meters: legs.reduce((sum, leg) => sum + leg.distanceMeters, 0),
    milliseconds: legs.reduce((sum, leg) => sum + leg.end - leg.start, 0),
    days: new Set(items.map((item) => localDay(item.start, item.utcOffsetMinutes))).size,
    trips: findTrips(items).length,
    places: placeKeys.size,
    countries: new Set(countries).size,
  };
}

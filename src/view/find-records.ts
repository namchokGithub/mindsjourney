import { localDay } from '@/domain/time';
import type { HiddenCircle } from '@/domain/hidden-ground';
import type { DayRange, Timeline } from '@/domain/types';
import { hideEnds, linkLegEnds, summarizePlaces } from './build-view';
import { type Trip, findTrips } from './trips';
import type { JourneyItem, NameablePlace, PlaceSummary } from './types';

/** `range` holds the days that show the record on the globe. */
export type Records = {
  /** The most distance between two visits. */
  longestTrip: {
    range: DayRange;
    trip: Trip;
    /** The places at its ends that the timeline knows. */
    places: NameablePlace[];
  } | null;
  /** The most trips on one day. The distance decides between equal days. */
  busiestDay: { range: DayRange; trips: number; meters: number } | null;
  /** The place with the latest first visit. */
  newestPlace: { range: DayRange; place: PlaceSummary } | null;
};

/** Nothing here is drawn. */
const NO_CAP: JourneyItem['cap'] = { center: [1, 0, 0], radius: 0 };

/**
 * Looks at the whole timeline with all transport modes, whatever the view shows. No position may be
 * in one of the `hidden` circles.
 */
export function findRecords(timeline: Timeline, hidden: HiddenCircle[] = []): Records {
  const visits = timeline.visits.filter(({ level }) => level === 0);
  const items = [
    ...timeline.activities.map((activity): JourneyItem => ({
      kind: 'leg',
      mode: activity.mode,
      start: activity.start,
      end: activity.end,
      utcOffsetMinutes: activity.utcOffsetMinutes,
      distanceMeters: activity.distanceMeters,
      cap: NO_CAP,
      from: { at: activity.from, placeKey: null },
      to: { at: activity.to, placeKey: null },
    })),
    ...visits.map(({ placeKey, start, end, utcOffsetMinutes }): JourneyItem => ({
      kind: 'visit',
      placeKey,
      start,
      end,
      utcOffsetMinutes,
      cap: NO_CAP,
    })),
  ].sort((a, b) => a.start - b.start || a.end - b.end);
  const places = summarizePlaces(visits);
  linkLegEnds(items, places);
  hideEnds(items, places, hidden);

  const days = new Map<number, { trips: number; meters: number }>();
  const dayAt = (time: number, utcOffsetMinutes: number) => {
    const day = localDay(time, utcOffsetMinutes);
    const total = days.get(day) ?? { trips: 0, meters: 0 };
    days.set(day, total);
    return total;
  };
  let longest: Trip | null = null;
  for (const trip of findTrips(items)) {
    if (trip.distanceMeters > (longest?.distanceMeters ?? 0)) longest = trip;
    dayAt(trip.start, trip.utcOffsetMinutes).trips++;
  }
  // By leg, like the calendar, so that both show the same distance for a day.
  for (const { start, utcOffsetMinutes, distanceMeters } of timeline.activities)
    dayAt(start, utcOffsetMinutes).meters += distanceMeters;

  let busiestDay: Records['busiestDay'] = null;
  for (const [day, { trips, meters }] of days) {
    if (trips === 0) continue;
    const isMore =
      !busiestDay ||
      trips > busiestDay.trips ||
      (trips === busiestDay.trips && meters > busiestDay.meters);
    if (isMore) busiestDay = { range: { fromDay: day, toDay: day }, trips, meters };
  }

  const place = places.reduce<PlaceSummary | null>(
    (newest, each) => (newest && newest.firstVisit >= each.firstVisit ? newest : each),
    null,
  );
  const first = visits.find(
    ({ placeKey, start }) => placeKey === place?.placeKey && start === place.firstVisit,
  );
  const dayOfFirst = first && localDay(first.start, first.utcOffsetMinutes);
  const ends = longest && [longest.from.placeKey, longest.to.placeKey];
  return {
    longestTrip: longest && {
      range: {
        fromDay: localDay(longest.start, longest.utcOffsetMinutes),
        toDay: localDay(longest.end, longest.utcOffsetMinutes),
      },
      trip: longest,
      places: places.filter(({ placeKey }) => ends!.includes(placeKey)),
    },
    busiestDay,
    newestPlace:
      place && dayOfFirst !== undefined
        ? { range: { fromDay: dayOfFirst, toDay: dayOfFirst }, place }
        : null,
  };
}

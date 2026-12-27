import { localDay } from '@/domain/time';
import type { Activity, DayRange, Visit } from '@/domain/types';

/** One local day with data. */
export type JourneyDay = {
  day: number;
  meters: number;
  /** Places that the user was at, also when the visit began on an earlier day. */
  places: number;
  /** Places that the user had never been to before. */
  newPlaces: number;
  /** The cities nearest to those places, in the order of the day. */
  cities: string[];
  /** False when nothing but a longer visit covers the day. A date range of this day is empty. */
  hasStart: boolean;
};

export const DAY_METRICS = ['meters', 'places', 'newPlaces'] as const;
export type DayMetric = (typeof DAY_METRICS)[number];

/**
 * Every day with data, in order. A trip counts for the day on which it starts, as in the bars of
 * the distance by date. A visit counts for each day that it covers.
 */
export function computeDays(timeline: { visits: Visit[]; activities: Activity[] }): JourneyDay[] {
  type Draft = Omit<JourneyDay, 'places' | 'cities'> & {
    placeKeys: Set<string>;
    cities: Set<string>;
  };
  const days = new Map<number, Draft>();
  const at = (day: number) => {
    let draft = days.get(day);
    if (!draft) {
      draft = {
        day,
        meters: 0,
        newPlaces: 0,
        hasStart: false,
        placeKeys: new Set(),
        cities: new Set(),
      };
      days.set(day, draft);
    }
    return draft;
  };

  for (const { start, utcOffsetMinutes, distanceMeters } of timeline.activities) {
    const draft = at(localDay(start, utcOffsetMinutes));
    draft.meters += distanceMeters;
    draft.hasStart = true;
  }
  const known = new Set<string>();
  const visits = timeline.visits
    .filter(({ level }) => level === 0)
    .sort((a, b) => a.start - b.start);
  for (const { start, end, utcOffsetMinutes, placeKey, nearestCity } of visits) {
    const first = localDay(start, utcOffsetMinutes);
    // A visit that ends at midnight does not reach the next day.
    const last = Math.max(first, localDay(end - 1, utcOffsetMinutes));
    for (let day = first; day <= last; day++) {
      const draft = at(day);
      draft.placeKeys.add(placeKey);
      if (nearestCity) draft.cities.add(nearestCity);
    }
    at(first).hasStart = true;
    if (!known.has(placeKey)) at(first).newPlaces++;
    known.add(placeKey);
  }
  return [...days.values()]
    .sort((a, b) => a.day - b.day)
    .map(({ placeKeys, cities, ...rest }) => ({
      ...rest,
      places: placeKeys.size,
      cities: [...cities],
    }));
}

/**
 * Three limits that split the days above zero into four groups of about the same size. With equal
 * steps of the distance, one flight would make every other day look empty.
 */
export function findLimits(days: JourneyDay[], metric: DayMetric): number[] {
  const values = days.map((day) => day[metric]).filter((value) => value > 0);
  values.sort((a, b) => a - b);
  return [0.25, 0.5, 0.75].map((share) => values[Math.ceil(values.length * share) - 1] ?? 0);
}

/** 0 for nothing, then 1 to 4. */
export const levelOf = (value: number, limits: number[]): number =>
  value > 0 ? 1 + limits.filter((limit) => value > limit).length : 0;

export type DaysSummary = {
  meters: number;
  /** Days with at least one trip. */
  travelDays: number;
  /** The most days in a row with a trip, and the first of them when two are equal. */
  longestRun: DayRange | null;
  farthest: JourneyDay | null;
};

/** Expects days in order. A run ends where the list ends, so the runs of two years never overlap. */
export function summarizeDays(days: JourneyDay[]): DaysSummary {
  const summary: DaysSummary = { meters: 0, travelDays: 0, longestRun: null, farthest: null };
  let run = null as DayRange | null;
  const lengthOf = (range: DayRange | null) => (range ? range.toDay - range.fromDay + 1 : 0);
  for (const day of days) {
    if (day.meters <= 0) continue;
    summary.meters += day.meters;
    summary.travelDays++;
    if (day.meters > (summary.farthest?.meters ?? 0)) summary.farthest = day;
    run = { fromDay: run?.toDay === day.day - 1 ? run.fromDay : day.day, toDay: day.day };
    if (lengthOf(run) > lengthOf(summary.longestRun)) summary.longestRun = run;
  }
  return summary;
}

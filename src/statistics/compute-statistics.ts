import { inRange, localDay } from '@/domain/time';
import type { Activity, DayRange, TransportMode, Visit } from '@/domain/types';

export type ModeTotal = {
  mode: TransportMode;
  meters: number;
  milliseconds: number;
  count: number;
};

export type Statistics = {
  meters: number;
  /** Sorted by distance, longest first. */
  modes: ModeTotal[];
  visits: number;
  places: number;
  /** Sorted by number of visits, most first. */
  countryCodes: string[];
  daysWithData: number;
};

export function computeStatistics(
  timeline: { visits: Visit[]; activities: Activity[] },
  range: DayRange,
): Statistics {
  const days = new Set<number>();
  const modes = new Map<TransportMode, ModeTotal>();
  let meters = 0;
  for (const activity of timeline.activities) {
    if (!inRange(range, activity.start, activity.utcOffsetMinutes)) continue;
    days.add(localDay(activity.start, activity.utcOffsetMinutes));
    meters += activity.distanceMeters;
    const total = modes.get(activity.mode) ?? {
      mode: activity.mode,
      meters: 0,
      milliseconds: 0,
      count: 0,
    };
    total.meters += activity.distanceMeters;
    total.milliseconds += activity.end - activity.start;
    total.count++;
    modes.set(activity.mode, total);
  }

  const places = new Set<string>();
  const countries = new Map<string, number>();
  let visits = 0;
  for (const visit of timeline.visits) {
    if (visit.level > 0 || !inRange(range, visit.start, visit.utcOffsetMinutes)) continue;
    days.add(localDay(visit.start, visit.utcOffsetMinutes));
    visits++;
    places.add(visit.placeKey);
    if (visit.countryCode) {
      countries.set(visit.countryCode, (countries.get(visit.countryCode) ?? 0) + 1);
    }
  }

  return {
    meters,
    modes: [...modes.values()].sort((a, b) => b.meters - a.meters),
    visits,
    places: places.size,
    countryCodes: [...countries].sort((a, b) => b[1] - a[1]).map(([code]) => code),
    daysWithData: days.size,
  };
}

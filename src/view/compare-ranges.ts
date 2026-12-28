import { DEFAULT_RANGE_DAYS, lastDays } from '@/domain/day-ranges';
import { addMonths, yearOf, yearsIn } from '@/domain/time';
import type { DayRange } from '@/domain/types';
import type { JourneyDay } from '@/statistics/journey-days';

/** `previous` and a year follow the main date range when that changes. */
export type CompareWith = 'previous' | { year: number } | DayRange;

export const isYear = (compareWith: CompareWith): compareWith is { year: number } =>
  typeof compareWith === 'object' && 'year' in compareWith;

/** The date range to compare `range` with. The year of a range is the one in which it ends. */
export function rangeFor(compareWith: CompareWith, range: DayRange): DayRange {
  if (compareWith === 'previous') {
    const days = range.toDay - range.fromDay + 1;
    return { fromDay: range.fromDay - days, toDay: range.fromDay - 1 };
  }
  if (isYear(compareWith)) {
    const months = (compareWith.year - yearOf(range.toDay)) * 12;
    return { fromDay: addMonths(range.fromDay, months), toDay: addMonths(range.toDay, months) };
  }
  return compareWith;
}

const hasRecords = (days: JourneyDay[], { fromDay, toDay }: DayRange) =>
  days.some(({ day, hasStart }) => hasStart && day >= fromDay && day <= toDay);

/** The other years with records on the same dates, newest first. Expects days in order. */
export function comparableYears(range: DayRange, days: JourneyDay[]): number[] {
  // The same dates of another year would overlap a range that is longer than a year.
  if (days.length === 0 || range.toDay >= addMonths(range.fromDay, 12)) return [];
  const [first, last] = [yearOf(days[0].day), yearOf(days[days.length - 1].day) + 1];
  return Array.from({ length: last - first + 1 }, (_, i) => last - i).filter(
    (year) => year !== yearOf(range.toDay) && hasRecords(days, rangeFor({ year }, range)),
  );
}

/** What to compare with until the user chooses. Prefers something that has records. */
export function defaultFor(range: DayRange, days: JourneyDay[]): CompareWith {
  const years = comparableYears(range, days);
  const earlier = years.find((year) => year < yearOf(range.toDay));
  if (earlier !== undefined) return { year: earlier };
  if (years.length === 0 || hasRecords(days, rangeFor('previous', range))) return 'previous';
  return { year: years[0] };
}

export type ComparePair = { range: DayRange; compareWith: CompareWith };

/** Two periods that both have records, for a comparison that has none. */
export function suggestPairs(range: DayRange, extent: DayRange, days: JourneyDay[]): ComparePair[] {
  if (hasRecords(days, range)) {
    const years = comparableYears(range, days).slice(0, 3);
    if (years.length > 0) return years.map((year) => ({ range, compareWith: { year } }));
  }
  const pairs = yearsIn(extent).flatMap(({ year: own, range }) => {
    const year = comparableYears(range, days).find((year) => year < own);
    return year !== undefined && hasRecords(days, range) ? [{ range, compareWith: { year } }] : [];
  });
  if (pairs.length > 0) return pairs.slice(0, 3);
  const latest = lastDays(extent, DEFAULT_RANGE_DAYS);
  return hasRecords(days, latest) && hasRecords(days, rangeFor('previous', latest))
    ? [{ range: latest, compareWith: 'previous' }]
    : [];
}

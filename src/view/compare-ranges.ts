import { DAY_MS } from '@/domain/time';
import type { DayRange } from '@/domain/types';

/** A preset follows the main date range when that changes. */
export type CompareWith = 'previous' | 'last-year' | DayRange;

function yearEarlier(day: number): number {
  const date = new Date(day * DAY_MS);
  const [year, month] = [date.getUTCFullYear() - 1, date.getUTCMonth()];
  const lastOfMonth = Date.UTC(year, month + 1, 0);
  // 29 February becomes 28 February.
  return Math.min(Date.UTC(year, month, date.getUTCDate()), lastOfMonth) / DAY_MS;
}

/** The date range to compare `range` with. */
export function rangeFor(compareWith: CompareWith, range: DayRange): DayRange {
  if (compareWith === 'previous') {
    const days = range.toDay - range.fromDay + 1;
    return { fromDay: range.fromDay - days, toDay: range.fromDay - 1 };
  }
  if (compareWith === 'last-year')
    return { fromDay: yearEarlier(range.fromDay), toDay: yearEarlier(range.toDay) };
  return compareWith;
}

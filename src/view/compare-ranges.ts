import { addMonths } from '@/domain/time';
import type { DayRange } from '@/domain/types';

/** A preset follows the main date range when that changes. */
export type CompareWith = 'previous' | 'last-year' | DayRange;

/** The date range to compare `range` with. */
export function rangeFor(compareWith: CompareWith, range: DayRange): DayRange {
  if (compareWith === 'previous') {
    const days = range.toDay - range.fromDay + 1;
    return { fromDay: range.fromDay - days, toDay: range.fromDay - 1 };
  }
  if (compareWith === 'last-year')
    return { fromDay: addMonths(range.fromDay, -12), toDay: addMonths(range.toDay, -12) };
  return compareWith;
}

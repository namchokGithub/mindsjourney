import type { DayRange } from './types';

/** Puts the ranges in order and joins those that touch or overlap. */
export function joinRanges(ranges: DayRange[]): DayRange[] {
  const joined: DayRange[] = [];
  for (const range of [...ranges].sort((a, b) => a.fromDay - b.fromDay)) {
    const last = joined.at(-1);
    if (last && range.fromDay <= last.toDay + 1) last.toDay = Math.max(last.toDay, range.toDay);
    else joined.push({ ...range });
  }
  return joined;
}

/** The days of the ranges that are not in `cut`. */
export const subtractRange = (ranges: DayRange[], cut: DayRange): DayRange[] =>
  ranges.flatMap(({ fromDay, toDay }) =>
    [
      { fromDay, toDay: Math.min(toDay, cut.fromDay - 1) },
      { fromDay: Math.max(fromDay, cut.toDay + 1), toDay },
    ].filter((rest) => rest.fromDay <= rest.toDay),
  );

/** The days of the ranges that are in `limit`. */
export const clipRanges = (ranges: DayRange[], limit: DayRange): DayRange[] =>
  ranges
    .map(({ fromDay, toDay }) => ({
      fromDay: Math.max(fromDay, limit.fromDay),
      toDay: Math.min(toDay, limit.toDay),
    }))
    .filter(({ fromDay, toDay }) => fromDay <= toDay);

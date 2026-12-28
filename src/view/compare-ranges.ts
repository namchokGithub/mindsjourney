import { DEFAULT_RANGE_DAYS, clipRanges, lastDays } from '@/domain/day-ranges';
import { addMonths, dayToIso, firstOfMonth, firstOfYear, yearOf } from '@/domain/time';
import type { DayRange } from '@/domain/types';
import type { JourneyDay } from '@/statistics/journey-days';

export const COMPARE_MODES = ['year', 'month', 'custom'] as const;
export type CompareMode = (typeof COMPARE_MODES)[number];
/** A calendar year or month. */
export type CompareUnit = Exclude<CompareMode, 'custom'>;

export type Comparison = {
  mode: CompareMode;
  /** The primary period and the other one. Whole years or months in these modes. */
  ranges: [DayRange, DayRange];
  /** Cuts both years or months to the dates that both have, or makes custom dates equally long. */
  isEquivalent: boolean;
};

const lengthOf = ({ fromDay, toDay }: DayRange) => toDay - fromDay + 1;
export const isSameRange = (a: DayRange, b: DayRange) =>
  a.fromDay === b.fromDay && a.toDay === b.toDay;

const hasRecords = (days: JourneyDay[], { fromDay, toDay }: DayRange) =>
  days.some(({ day, hasStart }) => hasStart && day >= fromDay && day <= toDay);

/** The year or month that `day` is in. */
export function unitAt(unit: CompareUnit, day: number): DayRange {
  const fromDay = unit === 'year' ? firstOfYear(yearOf(day)) : firstOfMonth(day);
  return { fromDay, toDay: addMonths(fromDay, unit === 'year' ? 12 : 1) - 1 };
}

/** The years or months with records, newest first. Expects days in order. */
export function unitsWith(unit: CompareUnit, days: JourneyDay[]): DayRange[] {
  const units: DayRange[] = [];
  for (const { day, hasStart } of days)
    if (hasStart && day > (units[0]?.toDay ?? -Infinity)) units.unshift(unitAt(unit, day));
  return units;
}

const monthOf = (day: number) => {
  const [year, month] = dayToIso(day).split('-').map(Number);
  return year * 12 + month;
};

/** Cuts `range` where the timeline cuts `other`, which is a part of `otherUnit`. */
function cutLike(range: DayRange, other: DayRange, otherUnit: DayRange): DayRange {
  const months = monthOf(range.fromDay) - monthOf(otherUnit.fromDay);
  const { fromDay, toDay } = other;
  return {
    fromDay:
      fromDay === otherUnit.fromDay
        ? range.fromDay
        : Math.max(range.fromDay, addMonths(fromDay, months)),
    toDay:
      toDay === otherUnit.toDay ? range.toDay : Math.min(range.toDay, addMonths(toDay, months)),
  };
}

/** The dates that count. A year or month never reaches past the timeline. */
export function rangesOf(
  { mode, ranges, isEquivalent }: Comparison,
  extent: DayRange,
): [DayRange, DayRange] {
  const [primary, other] = ranges;
  if (mode === 'custom') {
    if (!isEquivalent) return ranges;
    return [primary, { ...other, toDay: other.fromDay + lengthOf(primary) - 1 }];
  }
  const [now, before] = ranges.map((range) => clipRanges([range], extent)[0] ?? range);
  if (!isEquivalent) return [now, before];
  const cut: [DayRange, DayRange] = [
    clipRanges([cutLike(primary, before, other)], now)[0],
    clipRanges([cutLike(other, now, primary)], before)[0],
  ];
  // Two periods without a common date stay as they are.
  return cut[0] && cut[1] ? cut : [now, before];
}

const sameDatesIn = (range: DayRange, year: number): DayRange => {
  const months = (year - yearOf(range.toDay)) * 12;
  return { fromDay: addMonths(range.fromDay, months), toDay: addMonths(range.toDay, months) };
};

export const daysBefore = (range: DayRange): DayRange => ({
  fromDay: range.fromDay - lengthOf(range),
  toDay: range.fromDay - 1,
});

/** The same dates in the other years with records there, newest first. */
export function sameDates(range: DayRange, days: JourneyDay[]): DayRange[] {
  // In another year they would overlap a range that is longer than a year.
  if (days.length === 0 || range.toDay >= addMonths(range.fromDay, 12)) return [];
  const [first, last] = [yearOf(days[0].day), yearOf(days[days.length - 1].day) + 1];
  return Array.from({ length: last - first + 1 }, (_, i) => last - i)
    .filter((year) => year !== yearOf(range.toDay))
    .map((year) => sameDatesIn(range, year))
    .filter((other) => hasRecords(days, other));
}

/** Prefers the nearest earlier year, then the days before, then a later year. */
function customWith(range: DayRange, days: JourneyDay[]): Comparison {
  const years = sameDates(range, days);
  const before = daysBefore(range);
  const earlier = years.find(({ toDay }) => toDay < range.toDay);
  const other = earlier ?? (hasRecords(days, before) ? before : (years.at(-1) ?? before));
  return { mode: 'custom', ranges: [range, other], isEquivalent: true };
}

/** The year or month of `day` with the nearest one before it that has records. */
function unitsNear(mode: CompareUnit, day: number, days: JourneyDay[]): Comparison {
  const units = unitsWith(mode, days);
  const primary = units.find(({ fromDay }) => fromDay <= day) ?? units[0] ?? unitAt(mode, day);
  const aYearBefore = addMonths(primary.fromDay, -12);
  const other =
    units.find(({ fromDay }) => fromDay === aYearBefore) ??
    units.find(({ fromDay }) => fromDay < primary.fromDay) ??
    units.findLast(({ fromDay }) => fromDay > primary.fromDay) ??
    unitAt(mode, primary.fromDay - 1);
  return { mode, ranges: [primary, other], isEquivalent: true };
}

/** What the window opens with: the selected dates, as a year or a month if they are one. */
export function startWith(range: DayRange, extent: DayRange, days: JourneyDay[]): Comparison {
  for (const mode of ['year', 'month'] as const) {
    const [unit] = clipRanges([unitAt(mode, range.toDay)], extent);
    // A short timeline can lie within one year. Then there is no other year to compare with.
    if (unit && isSameRange(unit, range) && unitsWith(mode, days).length > 1)
      return unitsNear(mode, range.toDay, days);
  }
  return customWith(range, days);
}

export function changeMode(
  comparison: Comparison,
  mode: CompareMode,
  extent: DayRange,
  days: JourneyDay[],
): Comparison {
  const ranges = rangesOf(comparison, extent);
  if (mode === 'custom') return { ...comparison, mode, ranges };
  const { isEquivalent } = comparison;
  return { ...unitsNear(mode, ranges[0].toDay, days), isEquivalent };
}

/** Changes one of the periods. The same year or month twice makes the two change places. */
export function changeRange(comparison: Comparison, index: number, range: DayRange): Comparison {
  const { mode, ranges } = comparison;
  const [primary, other] = ranges;
  if (mode !== 'custom' && isSameRange(range, ranges[1 - index]))
    return { ...comparison, ranges: [other, primary] };
  return { ...comparison, ranges: index === 0 ? [range, other] : [primary, range] };
}

/** Comparisons that have records on both sides, for one that has none. */
export function suggest(
  { mode, ranges: [primary] }: Comparison,
  extent: DayRange,
  days: JourneyDay[],
): Comparison[] {
  const custom = (range: DayRange, other: DayRange): Comparison => ({
    mode: 'custom',
    ranges: [range, other],
    isEquivalent: true,
  });
  if (mode === 'custom' && hasRecords(days, primary)) {
    const others = sameDates(primary, days).slice(0, 3);
    if (others.length > 0) return others.map((other) => custom(primary, other));
  }
  const years = unitsWith('year', days);
  if (years.length > 1)
    return years
      .slice(1, 4)
      .map((other, i) => ({ mode: 'year', ranges: [years[i], other], isEquivalent: true }));
  const latest = lastDays(extent, DEFAULT_RANGE_DAYS);
  const before = daysBefore(latest);
  return hasRecords(days, latest) && hasRecords(days, before) ? [custom(latest, before)] : [];
}

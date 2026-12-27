import { DAY_MS, localDay } from '@/domain/time';
import type { DayRange } from '@/domain/types';
import type { JourneyItem } from './types';

export type PeriodLevel = 'year' | 'month' | 'day';

export type Period = DayRange & {
  level: PeriodLevel;
  meters: number;
  /** The first item that starts in the period, or null when there is none. */
  itemIndex: number | null;
};

type DayTotal = { meters: number; itemIndex: number };
export type DayTotals = ReadonlyMap<number, DayTotal>;

/** Longer ranges would need more bars than anyone can scan. */
const MAX_DAYS = 62;
const MAX_MONTHS = 24;

/** Distance per local day. A trip counts for the day on which it starts. */
export function totalDays(items: JourneyItem[]): DayTotals {
  const days = new Map<number, DayTotal>();
  items.forEach((item, itemIndex) => {
    const day = localDay(item.start, item.utcOffsetMinutes);
    const total = days.get(day) ?? { meters: 0, itemIndex };
    if (item.kind === 'leg') total.meters += item.distanceMeters;
    days.set(day, total);
  });
  return days;
}

/** First day of the year or month that `day` is in, moved by `steps` years or months. */
function startOf(level: PeriodLevel, day: number, steps = 0): number {
  if (level === 'day') return day + steps;
  const date = new Date(day * DAY_MS);
  const [year, month] = [date.getUTCFullYear(), date.getUTCMonth()];
  return (level === 'year' ? Date.UTC(year + steps, 0) : Date.UTC(year, month + steps)) / DAY_MS;
}

/** The coarsest detail that a date range needs. */
export function levelFor({ fromDay, toDay }: DayRange): PeriodLevel {
  if (toDay - fromDay < MAX_DAYS) return 'day';
  return startOf('month', fromDay, MAX_MONTHS) > toDay ? 'month' : 'year';
}

/** All years, months or days of a date range, also those without data. */
export function buildPeriods(days: DayTotals, range: DayRange, level: PeriodLevel): Period[] {
  const periods: Period[] = [];
  let fromDay = range.fromDay;
  while (fromDay <= range.toDay) {
    const next = startOf(level, fromDay, 1);
    const toDay = Math.min(range.toDay, next - 1);
    const period: Period = { level, fromDay, toDay, meters: 0, itemIndex: null };
    for (let day = fromDay; day <= toDay; day++) {
      const total = days.get(day);
      if (!total) continue;
      period.meters += total.meters;
      period.itemIndex ??= total.itemIndex;
    }
    periods.push(period);
    fromDay = next;
  }
  return periods;
}

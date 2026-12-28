import type { DayRange, EpochMs } from './types';

export const MINUTE_MS = 60_000;
export const HOUR_MS = 3_600_000;
export const DAY_MS = 86_400_000;

/** Local calendar day of a moment, for the offset that was in force there. */
export function localDay(time: EpochMs, utcOffsetMinutes: number): number {
  return Math.floor((time + utcOffsetMinutes * MINUTE_MS) / DAY_MS);
}

export function dayToIso(day: number): string {
  return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

/** Returns null for text that is not a real date. */
export function isoToDay(iso: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const time = Date.parse(`${iso}T00:00:00Z`);
  if (Number.isNaN(time)) return null;
  const day = time / DAY_MS;
  return dayToIso(day) === iso ? day : null;
}

/** The same date in another month. A date that the month lacks becomes its last day. */
export function addMonths(day: number, months: number): number {
  const date = new Date(day * DAY_MS);
  const [year, month] = [date.getUTCFullYear(), date.getUTCMonth() + months];
  const lastOfMonth = Date.UTC(year, month + 1, 0);
  return Math.min(Date.UTC(year, month, date.getUTCDate()), lastOfMonth) / DAY_MS;
}

export const firstOfMonth = (day: number): number => day - new Date(day * DAY_MS).getUTCDate() + 1;

/** Position in a week that starts on Monday. Day 0 was a Thursday. */
export const weekdayOf = (day: number): number => (((day + 3) % 7) + 7) % 7;

/** The weeks of the month around `day`. Null fills the places before and after the month. */
export function weeksOfMonth(day: number): (number | null)[][] {
  const first = firstOfMonth(day);
  return weeksBetween(first, addMonths(first, 1));
}

/** The weeks from `first` until the day before `next`. Null fills the places outside. */
export function weeksBetween(first: number, next: number): (number | null)[][] {
  const weeks: (number | null)[][] = [];
  for (let monday = first - weekdayOf(first); monday < next; monday += 7) {
    const week = Array.from({ length: 7 }, (_, i) => monday + i);
    weeks.push(week.map((each) => (each >= first && each < next ? each : null)));
  }
  return weeks;
}

export const yearOf = (day: number): number => new Date(day * DAY_MS).getUTCFullYear();
export const firstOfYear = (year: number): number => Date.UTC(year, 0) / DAY_MS;

/** The years that the range touches, newest first. The first and last one end where the range does. */
export function yearsIn({ fromDay, toDay }: DayRange): { year: number; range: DayRange }[] {
  const last = yearOf(toDay);
  return Array.from({ length: last - yearOf(fromDay) + 1 }, (_, i) => last - i).map((year) => ({
    year,
    range: {
      fromDay: Math.max(fromDay, firstOfYear(year)),
      toDay: Math.min(toDay, firstOfYear(year + 1) - 1),
    },
  }));
}

export function inRange(range: DayRange, time: EpochMs, utcOffsetMinutes: number): boolean {
  const day = localDay(time, utcOffsetMinutes);
  return day >= range.fromDay && day <= range.toDay;
}

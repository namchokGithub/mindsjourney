import type { DayRange, EpochMs } from './types';

export const MINUTE_MS = 60_000;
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

export function inRange(range: DayRange, time: EpochMs, utcOffsetMinutes: number): boolean {
  const day = localDay(time, utcOffsetMinutes);
  return day >= range.fromDay && day <= range.toDay;
}

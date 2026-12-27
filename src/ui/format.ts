import { formatDuration, intervalToDuration } from 'date-fns';
import { copy } from '@/copy';
import { DAY_MS, MINUTE_MS } from '@/domain/time';
import type { DayRange } from '@/domain/types';
import type { Period, PeriodLevel } from '@/view/periods';
import type { NameablePlace } from '@/view/types';

const LOCALE = 'en-GB';
// Times are shifted by the offset of the record and then read as UTC. The browser time zone plays no part.
const dateFormat = new Intl.DateTimeFormat(LOCALE, { timeZone: 'UTC', dateStyle: 'medium' });
const momentFormat = new Intl.DateTimeFormat(LOCALE, {
  timeZone: 'UTC',
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});
const utcFormat = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(LOCALE, { timeZone: 'UTC', ...options });
const periodFormats: Record<PeriodLevel, Intl.DateTimeFormat> = {
  year: utcFormat({ year: 'numeric' }),
  month: utcFormat({ month: 'long', year: 'numeric' }),
  day: utcFormat({ weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }),
};
const tickFormats: Record<PeriodLevel, Intl.DateTimeFormat> = {
  year: periodFormats.year,
  month: utcFormat({ month: 'short' }),
  day: utcFormat({ day: 'numeric' }),
};
const wholeNumber = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 });
const signed = new Intl.NumberFormat(LOCALE, {
  maximumFractionDigits: 0,
  signDisplay: 'exceptZero',
});
const oneDecimal = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 1 });

export const formatCount = (value: number) => wholeNumber.format(value);

export function formatKm(meters: number): string {
  const km = meters / 1000;
  return `${(km < 10 ? oneDecimal : wholeNumber).format(km)} km`;
}

/** Such as "+12%". Null when there is nothing to compare with. */
export function formatPercentChange(now: number, before: number): string | null {
  if (before === 0) return null;
  const percent = Math.round((now / before - 1) * 100);
  return percent === 0 ? copy.compare.same : `${signed.format(percent)}%`;
}

export const formatChange = (now: number, before: number): string =>
  now === before ? copy.compare.same : signed.format(now - before);

export function formatKm2(km2: number): string {
  return `${(km2 < 10 ? oneDecimal : wholeNumber).format(km2)} km²`;
}

export function formatMoment(time: number, utcOffsetMinutes: number): string {
  return momentFormat.format(time + utcOffsetMinutes * MINUTE_MS);
}

/** Start and end of a visit. The date appears once when both are on the same day. */
export function formatMoments(start: number, end: number, utcOffsetMinutes: number): string {
  const offset = utcOffsetMinutes * MINUTE_MS;
  return momentFormat.formatRange(start + offset, end + offset);
}

export function formatDay(time: number, utcOffsetMinutes: number): string {
  return dateFormat.format(time + utcOffsetMinutes * MINUTE_MS);
}

const clockFormat = utcFormat({ hour: '2-digit', minute: '2-digit' });
export const formatClock = (time: number, utcOffsetMinutes: number): string =>
  clockFormat.format(time + utcOffsetMinutes * MINUTE_MS);

/** Such as "Thu, 27 Mar 2025 · 18:19". */
export const formatDayAndClock = (time: number, utcOffsetMinutes: number): string =>
  `${periodFormats.day.format(time + utcOffsetMinutes * MINUTE_MS)} · ${formatClock(time, utcOffsetMinutes)}`;

/** Short, such as "2 h 14 min". Without minutes from 100 hours on. */
export function formatHours(milliseconds: number): string {
  const minutes = Math.round(milliseconds / MINUTE_MS);
  const hours = Math.floor(minutes / 60);
  if (hours === 0) return copy.share.minutes(minutes);
  if (hours >= 100 || minutes % 60 === 0) return copy.stats.hours(formatCount(hours));
  return `${copy.stats.hours(formatCount(hours))} ${copy.share.minutes(minutes % 60)}`;
}

export const formatDate = (day: number): string => dateFormat.format(day * DAY_MS);

/** Such as "Sat, 15 Mar 2025". */
export const formatLongDate = (day: number): string => periodFormats.day.format(day * DAY_MS);

const shortDateFormat = utcFormat({ day: 'numeric', month: 'short' });
/** Such as "15 Mar". */
export const formatShortDate = (day: number): string => shortDateFormat.format(day * DAY_MS);

const monthFormat = utcFormat({ month: 'short' });
const weekdayFormat = utcFormat({ weekday: 'short' });
export const formatMonth = (day: number): string => periodFormats.month.format(day * DAY_MS);
export const formatShortMonth = (day: number): string => monthFormat.format(day * DAY_MS);
export const formatWeekday = (day: number): string => weekdayFormat.format(day * DAY_MS);

export function formatRange({ fromDay, toDay }: DayRange): string {
  return dateFormat.formatRange(fromDay * DAY_MS, toDay * DAY_MS);
}

const dayAndMonth = utcFormat({ day: 'numeric', month: 'short' });
/** Without the year, for narrow windows. Two different years stay, because they would mislead. */
export function formatShortRange(range: DayRange): string {
  const [from, to] = [range.fromDay * DAY_MS, range.toDay * DAY_MS];
  const isOneYear = new Date(from).getUTCFullYear() === new Date(to).getUTCFullYear();
  return isOneYear ? dayAndMonth.formatRange(from, to) : formatRange(range);
}

export const formatPeriod = ({ level, fromDay }: Period): string =>
  periodFormats[level].format(fromDay * DAY_MS);

/** Label of a bar, and the month or year above it when a new one starts there. */
export function formatTick({ level, fromDay }: Period, isFirst: boolean): [string, string] {
  const date = new Date(fromDay * DAY_MS);
  const tick = tickFormats[level].format(date);
  if (level === 'day' && (isFirst || date.getUTCDate() === 1))
    return [tick, tickFormats.month.format(date)];
  if (level === 'month' && (isFirst || date.getUTCMonth() === 0))
    return [tick, tickFormats.year.format(date)];
  return [tick, ''];
}

/** The two largest units, such as "3 days 4 hours". */
export function formatTime(milliseconds: number): string {
  const duration = intervalToDuration({ start: 0, end: Math.max(MINUTE_MS, milliseconds) });
  const units = (['years', 'months', 'days', 'hours', 'minutes'] as const).filter(
    (unit) => duration[unit],
  );
  return formatDuration(duration, { format: units.slice(0, 2) });
}

export function placeName(
  place: NameablePlace,
  labels: ReadonlyMap<string, string>,
  countryNames: ReadonlyMap<string, string>,
): string {
  const known = labels.get(place.placeKey) ?? copy.place.kinds[place.kind];
  if (known) return known;
  const country = place.countryCode && (countryNames.get(place.countryCode) ?? place.countryCode);
  if (place.nearestCity) {
    return [copy.place.near(place.nearestCity), country].filter(Boolean).join(', ');
  }
  return country || `${place.at.lat.toFixed(3)}, ${place.at.lng.toFixed(3)}`;
}

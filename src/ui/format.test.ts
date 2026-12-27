import { expect, it } from 'vitest';
import type { PlaceSummary } from '@/view/types';
import {
  formatChange,
  formatKm,
  formatMoment,
  formatMoments,
  formatPercentChange,
  formatShortRange,
  formatTime,
  placeName,
} from './format';

const place: PlaceSummary = {
  placeKey: 'p',
  at: { lat: 1.23456, lng: -2 },
  kind: 'other',
  countryCode: 'TH',
  nearestCity: 'Bangkok',
  visits: 1,
  milliseconds: 0,
  firstVisit: 0,
};
const countries = new Map([['TH', 'Thailand']]);
const nameOf = (fields: Partial<PlaceSummary>, label?: string) =>
  placeName({ ...place, ...fields }, new Map(label ? [['p', label]] : []), countries);

it('names a place by label, then kind, then city, then country, then coordinates', () => {
  expect(nameOf({ kind: 'home' }, 'Noodle shop')).toBe('Noodle shop');
  expect(nameOf({ kind: 'home' })).toBe('Home');
  expect(nameOf({})).toBe('Near Bangkok, Thailand');
  expect(nameOf({ nearestCity: null })).toBe('Thailand');
  expect(nameOf({ nearestCity: null, countryCode: null })).toBe('1.235, -2.000');
});

it('shows a moment in the offset of the record', () => {
  const time = Date.parse('2024-04-03T23:30:00Z');
  expect(formatMoment(time, 540)).toContain('4 Apr 2024');
  expect(formatMoment(time, 540)).toContain('08:30');
  expect(formatMoment(time, -60)).toContain('22:30');
});

it('formats distances and durations', () => {
  expect(formatKm(1549)).toBe('1.5 km');
  expect(formatKm(1_234_567)).toBe('1,235 km');
  expect(formatTime(3 * 3_600_000 + 5 * 60_000)).toBe('3 hours 5 minutes');
  expect(formatTime(0)).toBe('1 minute');
});

it('shows the date of a visit once unless it ends on another day', () => {
  const start = Date.parse('2024-04-03T10:00:00Z');
  expect(formatMoments(start, start + 3_600_000, 0).match(/2024/g)).toHaveLength(1);
  expect(formatMoments(start, start + 20 * 3_600_000, 0)).toMatch(/3 Apr.*4 Apr/);
});

it('describes a change, also when there is nothing to compare with', () => {
  expect(formatPercentChange(150, 100)).toBe('+50%');
  expect(formatPercentChange(0, 100)).toBe('-100%');
  expect(formatPercentChange(1001, 1000)).toBe('same');
  expect(formatPercentChange(5, 0)).toBeNull();
  expect(formatChange(3, 5)).toBe('-2');
  expect(formatChange(5, 5)).toBe('same');
});
it('leaves the year out of a short range only when both days are in the same year', () => {
  const day = (text: string) => Date.parse(text) / 86_400_000;
  const short = (from: string, to: string) =>
    formatShortRange({ fromDay: day(from), toDay: day(to) });
  expect(short('2025-03-15', '2025-04-13')).not.toContain('2025');
  expect(short('2024-12-30', '2025-01-02')).toMatch(/2024.*2025/);
});

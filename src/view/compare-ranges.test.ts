import { expect, it } from 'vitest';
import { dayToIso, isoToDay } from '@/domain/time';
import type { DayRange } from '@/domain/types';
import type { JourneyDay } from '@/statistics/journey-days';
import {
  type CompareWith,
  comparableYears,
  defaultFor,
  rangeFor,
  suggestPairs,
} from './compare-ranges';

const range = (from: string, to: string) => ({ fromDay: isoToDay(from)!, toDay: isoToDay(to)! });
const text = ({ fromDay, toDay }: DayRange) => [dayToIso(fromDay), dayToIso(toDay)];
const compared = (compareWith: CompareWith, from: string, to: string) =>
  text(rangeFor(compareWith, range(from, to)));
const daysOn = (...dates: string[]) =>
  dates.map((date) => ({ day: isoToDay(date)!, hasStart: true }) as JourneyDay);

it('takes the same number of days right before the range', () => {
  expect(compared('previous', '2024-03-01', '2024-03-30')).toEqual(['2024-01-31', '2024-02-29']);
  expect(compared('previous', '2024-03-01', '2024-03-01')).toEqual(['2024-02-29', '2024-02-29']);
});

it('takes the same dates of any year, before or after', () => {
  expect(compared({ year: 2021 }, '2025-01-01', '2025-12-31')).toEqual([
    '2021-01-01',
    '2021-12-31',
  ]);
  expect(compared({ year: 2026 }, '2025-06-01', '2025-06-30')).toEqual([
    '2026-06-01',
    '2026-06-30',
  ]);
  expect(compared({ year: 2023 }, '2024-02-29', '2024-03-31')).toEqual([
    '2023-02-28',
    '2023-03-31',
  ]);
  expect(compared({ year: 2023 }, '2024-12-20', '2025-01-05')).toEqual([
    '2022-12-20',
    '2023-01-05',
  ]);
});

it('keeps a range that the user chose', () => {
  const chosen = range('2020-01-01', '2020-01-02');
  expect(rangeFor(chosen, range('2024-01-01', '2024-01-02'))).toEqual(chosen);
});

it('offers only the years with records on the same dates', () => {
  const days = daysOn('2021-06-10', '2022-01-01', '2023-06-10', '2024-06-10', '2025-06-10');
  expect(comparableYears(range('2024-06-01', '2024-06-30'), days)).toEqual([2025, 2023, 2021]);
  expect(comparableYears(range('2021-06-10', '2025-06-10'), days)).toEqual([]);
  expect(comparableYears(range('2024-06-01', '2024-06-30'), [])).toEqual([]);
});

it('starts with the nearest earlier year, then the days before, then a later year', () => {
  const june = range('2024-06-01', '2024-06-30');
  expect(defaultFor(june, daysOn('2021-06-10', '2022-06-10', '2024-05-20'))).toEqual({
    year: 2022,
  });
  expect(defaultFor(june, daysOn('2024-05-20', '2025-06-10'))).toBe('previous');
  expect(defaultFor(june, daysOn('2024-06-10', '2025-06-10'))).toEqual({ year: 2025 });
  expect(defaultFor(june, daysOn('2024-06-10'))).toBe('previous');
});

it('suggests two periods with records when the chosen ones have none', () => {
  const extent = range('2023-02-01', '2024-07-05');
  const years = daysOn('2023-02-01', '2023-06-10', '2024-06-10', '2024-07-05');
  const [pair] = suggestPairs(extent, extent, years);
  expect(text(pair.range)).toEqual(['2024-01-01', '2024-07-05']);
  expect(pair.compareWith).toEqual({ year: 2023 });

  const short = range('2024-01-04', '2024-07-05');
  const [recent] = suggestPairs(short, short, daysOn('2024-01-04', '2024-05-20', '2024-07-05'));
  expect(text(recent.range)).toEqual(['2024-06-06', '2024-07-05']);
  expect(recent.compareWith).toBe('previous');
  expect(suggestPairs(short, short, daysOn('2024-01-04'))).toEqual([]);
});

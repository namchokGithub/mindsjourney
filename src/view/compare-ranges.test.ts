import { expect, it } from 'vitest';
import { dayToIso, isoToDay } from '@/domain/time';
import type { DayRange } from '@/domain/types';
import type { JourneyDay } from '@/statistics/journey-days';
import {
  type CompareMode,
  changeMode,
  changeRange,
  rangesOf,
  sameDates,
  startWith,
  suggest,
  unitAt,
} from './compare-ranges';

const range = (from: string, to: string) => ({ fromDay: isoToDay(from)!, toDay: isoToDay(to)! });
const text = (ranges: DayRange[]) =>
  ranges.map(({ fromDay, toDay }) => `${dayToIso(fromDay)} ${dayToIso(toDay)}`);
const daysOn = (...dates: string[]) =>
  dates.map((date) => ({ day: isoToDay(date)!, hasStart: true }) as JourneyDay);
/** Compares the years or months in which two days are. */
const units = (
  mode: 'year' | 'month',
  a: string,
  b: string,
  extent: DayRange,
  isEquivalent = true,
) =>
  text(
    rangesOf(
      {
        mode,
        ranges: [unitAt(mode, isoToDay(a)!), unitAt(mode, isoToDay(b)!)],
        isEquivalent,
      },
      extent,
    ),
  );

it('cuts both years to the dates that both have', () => {
  const extent = range('2023-03-12', '2026-07-05');
  expect(units('year', '2026-01-01', '2025-01-01', extent)).toEqual([
    '2026-01-01 2026-07-05',
    '2025-01-01 2025-07-05',
  ]);
  expect(units('year', '2025-01-01', '2024-01-01', extent)).toEqual([
    '2025-01-01 2025-12-31',
    '2024-01-01 2024-12-31',
  ]);
  expect(units('year', '2023-05-01', '2026-01-01', extent)).toEqual([
    '2023-03-12 2023-07-05',
    '2026-03-12 2026-07-05',
  ]);
});

it('shows whole years when the dates need not match, or when they have none in common', () => {
  expect(
    units('year', '2026-01-01', '2025-01-01', range('2024-01-01', '2026-07-05'), false),
  ).toEqual(['2026-01-01 2026-07-05', '2025-01-01 2025-12-31']);
  expect(units('year', '2026-01-01', '2025-12-01', range('2025-11-01', '2026-02-05'))).toEqual([
    '2026-01-01 2026-02-05',
    '2025-11-01 2025-12-31',
  ]);
});

it('does not cut a longer month to a complete shorter one', () => {
  const extent = range('2025-01-01', '2026-07-05');
  expect(units('month', '2025-07-01', '2025-06-01', extent)).toEqual([
    '2025-07-01 2025-07-31',
    '2025-06-01 2025-06-30',
  ]);
  expect(units('month', '2026-07-01', '2025-02-01', extent)).toEqual([
    '2026-07-01 2026-07-05',
    '2025-02-01 2025-02-05',
  ]);
});

it('makes custom dates equally long on request', () => {
  const ranges: [DayRange, DayRange] = [
    range('2026-06-01', '2026-06-10'),
    range('2020-01-01', '2020-03-01'),
  ];
  const extent = range('2020-01-01', '2026-07-05');
  expect(text(rangesOf({ mode: 'custom', ranges, isEquivalent: true }, extent))[1]).toBe(
    '2020-01-01 2020-01-10',
  );
  expect(rangesOf({ mode: 'custom', ranges, isEquivalent: false }, extent)).toEqual(ranges);
});

it('finds the same dates only in years with records there', () => {
  const days = daysOn('2021-06-10', '2022-01-01', '2023-06-10', '2024-06-10', '2025-06-10');
  expect(text(sameDates(range('2024-06-01', '2024-06-30'), days))).toEqual([
    '2025-06-01 2025-06-30',
    '2023-06-01 2023-06-30',
    '2021-06-01 2021-06-30',
  ]);
  expect(sameDates(range('2021-06-10', '2025-06-10'), days)).toEqual([]);
});

it('starts with the selected dates and something that has records', () => {
  const extent = range('2023-01-05', '2026-07-05');
  const start = (selected: DayRange, ...dates: string[]): [CompareMode, ...string[]] => {
    const { mode, ranges } = startWith(selected, extent, daysOn(...dates));
    return [mode, ...text(ranges)];
  };
  const june = range('2026-06-06', '2026-07-05');
  expect(start(june, '2024-06-10', '2026-05-20', '2026-06-10')).toEqual([
    'custom',
    '2026-06-06 2026-07-05',
    '2024-06-06 2024-07-05',
  ]);
  expect(start(june, '2026-05-20', '2026-06-10')[2]).toBe('2026-05-07 2026-06-05');
  // 2026 ends with the timeline. 2025 has no records.
  expect(start(range('2026-01-01', '2026-07-05'), '2024-06-10', '2026-06-10')).toEqual([
    'year',
    '2026-01-01 2026-12-31',
    '2024-01-01 2024-12-31',
  ]);
  expect(
    start(range('2025-06-01', '2025-06-30'), '2024-06-10', '2025-05-10', '2025-06-10'),
  ).toEqual(['month', '2025-06-01 2025-06-30', '2024-06-01 2024-06-30']);
});

it('keeps the dates when the mode changes to custom, and swaps equal years', () => {
  const extent = range('2024-01-01', '2026-07-05');
  const days = daysOn('2024-02-01', '2025-02-01', '2026-02-01', '2026-07-01');
  const custom = startWith(range('2026-06-06', '2026-07-05'), extent, days);
  const years = changeMode(custom, 'year', extent, days);
  expect(text(years.ranges)).toEqual(['2026-01-01 2026-12-31', '2025-01-01 2025-12-31']);
  expect(text(changeMode(years, 'custom', extent, days).ranges)).toEqual([
    '2026-01-01 2026-07-05',
    '2025-01-01 2025-07-05',
  ]);
  expect(changeRange(years, 0, years.ranges[1]).ranges).toEqual([...years.ranges].reverse());
});

it('suggests comparisons with records on both sides', () => {
  const extent = range('2024-01-04', '2026-07-05');
  const all = startWith(extent, extent, daysOn('2024-01-04', '2025-01-01', '2026-07-05'));
  const days = daysOn('2024-01-04', '2025-01-01', '2026-07-05');
  expect(suggest(all, extent, days).map(({ ranges }) => text(ranges))).toEqual([
    ['2026-01-01 2026-12-31', '2025-01-01 2025-12-31'],
    ['2025-01-01 2025-12-31', '2024-01-01 2024-12-31'],
  ]);

  const short = range('2024-01-04', '2024-07-05');
  const oneYear = daysOn('2024-01-04', '2024-05-20', '2024-07-05');
  const [recent] = suggest(startWith(short, short, oneYear), short, oneYear);
  expect(text(recent.ranges)).toEqual(['2024-06-06 2024-07-05', '2024-05-07 2024-06-05']);
  const single = daysOn('2024-01-04');
  expect(suggest(startWith(short, short, single), short, single)).toEqual([]);
});

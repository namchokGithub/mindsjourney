import { expect, it } from 'vitest';
import type { JourneyDay } from '@/statistics/journey-days';
import { buildSeries, niceTicks } from './compare-series';

const days = (meters: Record<number, number>) =>
  Object.entries(meters).map(([day, value]) => ({ day: +day, meters: value }) as JourneyDay);
const extent = { fromDay: 100, toDay: 500 };
const valuesOf = (...input: Parameters<typeof buildSeries>) =>
  buildSeries(...input).lines.map((line) => line.map(({ value }) => value));

it('lines up two periods by the days since their start', () => {
  const ranges = [
    { fromDay: 200, toDay: 203 },
    { fromDay: 100, toDay: 101 },
  ];
  const records = days({ 100: 5, 200: 10, 202: 30, 204: 99 });
  expect(valuesOf(records, ranges, extent, 'meters', false)).toEqual([
    [10, 0, 30, 0],
    [5, 0],
  ]);
  expect(valuesOf(records, ranges, extent, 'meters', true)).toEqual([
    [10, 10, 40, 40],
    [5, 5],
  ]);
  expect(valuesOf(records, ranges, extent, 'travelDays', true)[0]).toEqual([1, 1, 2, 2]);
});

it('has no value outside the timeline, so that a line ends instead of staying flat', () => {
  const ranges = [
    { fromDay: 499, toDay: 502 },
    { fromDay: 98, toDay: 101 },
  ];
  expect(valuesOf(days({ 100: 5, 500: 7 }), ranges, extent, 'meters', true)).toEqual([
    [0, 7, null, null],
    [null, null, 5, 5],
  ]);
});

it('takes weeks and then months for longer periods, without losing a day', () => {
  const records = days(Object.fromEntries(Array.from({ length: 900 }, (_, i) => [i, 1])));
  const all = { fromDay: 0, toDay: 900 };
  for (const [length, step, count] of [
    [62, 'day', 62],
    [365, 'week', 53],
    [731, 'month', 25],
  ] as const) {
    const range = { fromDay: 0, toDay: length - 1 };
    const series = buildSeries(records, [range, range], all, 'meters', false);
    expect([series.step, series.lines[0].length]).toEqual([step, count]);
    expect(series.lines[0].reduce((sum, { value }) => sum + value!, 0)).toBe(length);
  }
});

it('finds round steps for the axis', () => {
  expect(niceTicks(43, 4)).toEqual([0, 20, 40, 60]);
  expect(niceTicks(2, 4)).toEqual([0, 1, 2]);
  expect(niceTicks(0, 4)).toEqual([0, 1]);
});

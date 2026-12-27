import { expect, it } from 'vitest';
import { isoToDay, localDay } from '@/domain/time';
import { HOUR, T0, makeActivity, makeVisit } from '@/test-support';
import { buildTrack } from '@/timeline/build-legs';
import { buildView } from './build-view';
import { buildPeriods, levelFor, totalDays } from './periods';

const day = (iso: string) => isoToDay(iso)!;
const range = (from: string, to: string) => ({ fromDay: day(from), toDay: day(to) });

const first = localDay(T0, 0);
const { items } = buildView(
  {
    visits: [makeVisit({ start: T0 + 50 * HOUR })],
    activities: [
      makeActivity({ start: T0, distanceMeters: 1000 }),
      makeActivity({ start: T0 + 2 * HOUR, distanceMeters: 500 }),
      // 23:00 UTC is the next day in Bangkok.
      makeActivity({ start: T0 + 23 * HOUR, distanceMeters: 70, utcOffsetMinutes: 420 }),
    ],
    pathBlocks: [],
  },
  buildTrack([]),
  { fromDay: first, toDay: first + 9 },
  [],
);
const days = totalDays(items);

it('adds up the distance per local day and keeps empty days', () => {
  const periods = buildPeriods(days, { fromDay: first, toDay: first + 3 }, 'day');
  expect(periods.map(({ meters, itemIndex }) => [meters, itemIndex])).toEqual([
    [1500, 0],
    [70, 2],
    [0, 3],
    [0, null],
  ]);
});

it('cuts months and years at the calendar and at the range', () => {
  const months = buildPeriods(days, range('2024-01-31', '2024-04-05'), 'month');
  expect(months.map(({ fromDay, toDay }) => [fromDay, toDay])).toEqual([
    [day('2024-01-31'), day('2024-01-31')],
    [day('2024-02-01'), day('2024-02-29')],
    [day('2024-03-01'), day('2024-03-31')],
    [day('2024-04-01'), day('2024-04-05')],
  ]);
  expect(months[3]).toMatchObject({ meters: 1570, itemIndex: 0 });
  const years = buildPeriods(days, range('2023-12-31', '2025-01-01'), 'year');
  expect(years.map(({ meters }) => meters)).toEqual([0, 1570, 0]);
});

it('chooses years, months or days by the length of the range', () => {
  expect(levelFor(range('2024-03-01', '2024-04-30'))).toBe('day');
  expect(levelFor(range('2024-03-01', '2024-05-31'))).toBe('month');
  expect(levelFor(range('2023-03-15', '2025-02-28'))).toBe('month');
  expect(levelFor(range('2023-03-15', '2025-03-01'))).toBe('year');
});

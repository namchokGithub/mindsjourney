import { expect, it } from 'vitest';
import { addMonths, dayToIso, isoToDay, weekdayOf, weeksOfMonth, yearsIn } from './time';

const moved = (iso: string, months: number) => dayToIso(addMonths(isoToDay(iso)!, months));

it('moves by months and stays inside a shorter month', () => {
  expect(moved('2024-01-31', 1)).toBe('2024-02-29');
  expect(moved('2024-02-29', -12)).toBe('2023-02-28');
  expect(moved('2024-12-15', 1)).toBe('2025-01-15');
  expect(moved('2024-01-15', -1)).toBe('2023-12-15');
});

it('starts a week on Monday, also before 1970', () => {
  expect(weekdayOf(isoToDay('2024-01-01')!)).toBe(0);
  expect(weekdayOf(isoToDay('2024-01-07')!)).toBe(6);
  expect(weekdayOf(isoToDay('1969-12-22')!)).toBe(0);
});

it('lays out the days of a month in weeks', () => {
  const weeks = weeksOfMonth(isoToDay('2024-02-10')!);
  expect(weeks).toHaveLength(5);
  expect(weeks[0].map((day) => day && dayToIso(day))).toEqual([
    null,
    null,
    null,
    '2024-02-01',
    '2024-02-02',
    '2024-02-03',
    '2024-02-04',
  ]);
  expect(weeks.flat().filter((day) => day !== null)).toHaveLength(29);
  // Four full weeks: February 2021 began on a Monday.
  expect(weeksOfMonth(isoToDay('2021-02-28')!)).toHaveLength(4);
});

it('splits a range into its years, newest first, and keeps its first and last day', () => {
  const range = { fromDay: isoToDay('2022-11-20')!, toDay: isoToDay('2024-02-03')! };
  const years = yearsIn(range).map(({ year, range }) => [
    year,
    dayToIso(range.fromDay),
    dayToIso(range.toDay),
  ]);
  expect(years).toEqual([
    [2024, '2024-01-01', '2024-02-03'],
    [2023, '2023-01-01', '2023-12-31'],
    [2022, '2022-11-20', '2022-12-31'],
  ]);
});

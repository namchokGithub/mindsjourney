import { expect, it } from 'vitest';
import { dayToIso, isoToDay } from '@/domain/time';
import { type CompareWith, rangeFor } from './compare-ranges';

const range = (from: string, to: string) => ({ fromDay: isoToDay(from)!, toDay: isoToDay(to)! });
const compared = (compareWith: CompareWith, from: string, to: string) => {
  const { fromDay, toDay } = rangeFor(compareWith, range(from, to));
  return [dayToIso(fromDay), dayToIso(toDay)];
};

it('takes the same number of days right before the range', () => {
  expect(compared('previous', '2024-03-01', '2024-03-30')).toEqual(['2024-01-31', '2024-02-29']);
  expect(compared('previous', '2024-03-01', '2024-03-01')).toEqual(['2024-02-29', '2024-02-29']);
});

it('takes the same dates one year earlier', () => {
  expect(compared('last-year', '2025-01-01', '2025-12-31')).toEqual(['2024-01-01', '2024-12-31']);
  expect(compared('last-year', '2024-02-29', '2024-03-31')).toEqual(['2023-02-28', '2023-03-31']);
});

it('keeps a range that the user chose', () => {
  const chosen = range('2020-01-01', '2020-01-02');
  expect(rangeFor(chosen, range('2024-01-01', '2024-01-02'))).toEqual(chosen);
});

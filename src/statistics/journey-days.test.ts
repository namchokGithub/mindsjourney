import { expect, it } from 'vitest';
import { localDay } from '@/domain/time';
import { HOUR, T0, makeActivity, makeVisit } from '@/test-support';
import { type JourneyDay, computeDays, findLimits, levelOf, summarizeDays } from './journey-days';

const DAY = localDay(T0, 0);
const at = (day: number, hour: number) => T0 + (day * 24 + hour) * HOUR;

it('adds up trips on the local day on which they start', () => {
  const activities = [
    makeActivity({ start: at(0, 23), distanceMeters: 500 }),
    makeActivity({ start: at(0, 23), distanceMeters: 300, utcOffsetMinutes: 120 }),
    makeActivity({ start: at(1, 5), distanceMeters: 20 }),
  ];
  const days = computeDays({ visits: [], activities });
  expect(days.map(({ day, meters }) => [day - DAY, meters])).toEqual([
    [0, 500],
    [1, 320],
  ]);
});

it('counts a long visit on every day that it covers, but new only on the first', () => {
  const visits = [
    makeVisit({ start: at(0, 20), end: at(3, 0), placeKey: 'hotel', nearestCity: 'Kyoto' }),
    makeVisit({ start: at(3, 9), end: at(3, 10), placeKey: 'hotel', nearestCity: 'Kyoto' }),
    makeVisit({ start: at(3, 12), end: at(3, 13), placeKey: 'cafe', nearestCity: 'Osaka' }),
    makeVisit({ start: at(3, 12), end: at(3, 13), placeKey: 'shop', level: 1 }),
  ];
  const days = computeDays({ visits, activities: [] });
  expect(days).toEqual([
    { day: DAY, meters: 0, places: 1, newPlaces: 1, cities: ['Kyoto'], hasStart: true },
    { day: DAY + 1, meters: 0, places: 1, newPlaces: 0, cities: ['Kyoto'], hasStart: false },
    { day: DAY + 2, meters: 0, places: 1, newPlaces: 0, cities: ['Kyoto'], hasStart: false },
    {
      day: DAY + 3,
      meters: 0,
      places: 2,
      newPlaces: 1,
      cities: ['Kyoto', 'Osaka'],
      hasStart: true,
    },
  ]);
});

const makeDays = (...meters: number[]) => meters.map((value) => ({ meters: value }) as JourneyDay);
const levelsOf = (...meters: number[]) => {
  const limits = findLimits(makeDays(...meters), 'meters');
  return meters.map((value) => levelOf(value, limits));
};

it('gives each level about the same number of days, whatever the longest day is', () => {
  expect(levelsOf(0, 1, 2, 3, 4, 5, 6, 7, 4_000_000)).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4]);
});

it('gives equal days the same level', () => {
  expect(levelsOf(5, 5, 5, 0)).toEqual([1, 1, 1, 0]);
  expect(levelsOf()).toEqual([]);
});

it('sums up days, and finds the longest run and the farthest day', () => {
  const makeRun = (...entries: [number, number][]) =>
    entries.map(([day, meters]) => ({ day, meters }) as JourneyDay);
  // Day 3 has data but no trip, and day 7 has no data.
  const days = makeRun([1, 5], [2, 9], [3, 0], [4, 1], [5, 1], [6, 30], [8, 30], [9, 1], [10, 1]);
  expect(summarizeDays(days)).toEqual({
    meters: 78,
    travelDays: 8,
    longestRun: { fromDay: 4, toDay: 6 },
    farthest: { day: 6, meters: 30 },
  });
  expect(summarizeDays(makeRun([3, 0]))).toEqual({
    meters: 0,
    travelDays: 0,
    longestRun: null,
    farthest: null,
  });
});

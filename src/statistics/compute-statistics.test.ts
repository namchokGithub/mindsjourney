import { expect, it } from 'vitest';
import { localDay } from '@/domain/time';
import { HOUR, makeActivity, makeVisit, T0 } from '@/test-support';
import { computeStatistics } from './compute-statistics';

const DAY = localDay(T0, 0);
const all = { fromDay: DAY - 10, toDay: DAY + 10 };

it('sums the distance and time that the file reports per mode', () => {
  const activities = [
    makeActivity({ start: T0, mode: 'walking', distanceMeters: 500 }),
    makeActivity({ start: T0 + HOUR, distanceMeters: 7000 }),
    makeActivity({ start: T0 + 30 * HOUR, distanceMeters: 1000.5 }),
  ];
  const result = computeStatistics({ visits: [], activities }, all);
  expect(result.meters).toBe(8500.5);
  expect(result.modes).toEqual([
    { mode: 'car', meters: 8000.5, milliseconds: 2 * HOUR, count: 2 },
    { mode: 'walking', meters: 500, milliseconds: HOUR, count: 1 },
  ]);
  expect(result.daysWithData).toBe(2);
});

it('counts places once and leaves out nested visits', () => {
  const visits = [
    makeVisit({ placeKey: 'x', countryCode: 'JP' }),
    makeVisit({ placeKey: 'y', countryCode: 'TH', start: T0 + HOUR }),
    makeVisit({ placeKey: 'y', countryCode: 'TH', start: T0 + 2 * HOUR }),
    makeVisit({ placeKey: 'z', countryCode: 'FR', level: 1 }),
  ];
  expect(computeStatistics({ visits, activities: [] }, all)).toMatchObject({
    visits: 3,
    places: 2,
    countryCodes: ['TH', 'JP'],
    daysWithData: 1,
  });
});

it('uses local midnight of the record as the edge of the range', () => {
  const offset = 7 * 60;
  const midnight = T0 - offset * 60_000;
  const activities = [midnight - 1, midnight, midnight + 24 * HOUR - 1, midnight + 24 * HOUR].map(
    (start) => makeActivity({ start, utcOffsetMinutes: offset, distanceMeters: 1 }),
  );
  const result = computeStatistics({ visits: [], activities }, { fromDay: DAY, toDay: DAY });
  expect(result.meters).toBe(2);
});

import { expect, it } from 'vitest';
import { localDay } from '@/domain/time';
import { HOUR, T0, makeActivity, makeVisit } from '@/test-support';
import { findRecords } from './find-records';

const DAY = localDay(T0, 0);
const HOME = { lat: 13, lng: 100 };
const FAR = { lat: 18, lng: 99 };
const at = (day: number, hour: number) => T0 + (day * 24 + hour) * HOUR;
const makeTimeline = (fields = {}) => ({ visits: [], activities: [], pathBlocks: [], ...fields });

it('adds up the legs between two visits to find the longest trip', () => {
  const visits = [
    makeVisit({ start: at(0, 0), end: at(0, 8), placeKey: 'home', at: HOME }),
    makeVisit({ start: at(1, 3), end: at(1, 9), placeKey: 'hotel', at: FAR }),
  ];
  const activities = [
    makeActivity({ start: at(0, 20), distanceMeters: 300, from: HOME, to: FAR, mode: 'train' }),
    makeActivity({ start: at(1, 1), distanceMeters: 300, from: FAR, to: FAR, mode: 'bus' }),
    makeActivity({ start: at(3, 1), distanceMeters: 500 }),
  ];
  const { longestTrip } = findRecords(makeTimeline({ visits, activities }));
  expect(longestTrip).toMatchObject({
    range: { fromDay: DAY, toDay: DAY + 1 },
    trip: { distanceMeters: 600, from: { placeKey: 'home' }, to: { placeKey: 'hotel' } },
  });
  expect(longestTrip!.places.map(({ placeKey }) => placeKey)).toEqual(['home', 'hotel']);
});

it('takes the day with the most trips, not the longest one', () => {
  const trip = (day: number, hour: number, distanceMeters: number) => [
    makeActivity({ start: at(day, hour), distanceMeters }),
  ];
  const visits = [0, 2, 3].flatMap((day) => [
    makeVisit({ start: at(day, 3), end: at(day, 5), placeKey: 'work' }),
    makeVisit({ start: at(day, 12), end: at(day, 13), placeKey: 'home' }),
  ]);
  const activities = [
    ...[trip(0, 1, 10), trip(0, 6, 10)],
    ...[trip(2, 1, 20), trip(2, 6, 10)],
    ...trip(3, 6, 90_000),
  ].flat();
  expect(findRecords(makeTimeline({ visits, activities })).busiestDay).toEqual({
    range: { fromDay: DAY + 2, toDay: DAY + 2 },
    trips: 2,
    meters: 30,
  });
});

it('takes the place with the latest first visit, on its local day', () => {
  const visits = [
    makeVisit({ start: at(0, 1), placeKey: 'home' }),
    makeVisit({ start: at(4, 23), placeKey: 'cafe', utcOffsetMinutes: 120 }),
    makeVisit({ start: at(6, 1), placeKey: 'cafe' }),
    makeVisit({ start: at(8, 1), placeKey: 'home' }),
    makeVisit({ start: at(9, 1), placeKey: 'shop', level: 1 }),
  ];
  const { newestPlace } = findRecords(makeTimeline({ visits }));
  expect(newestPlace).toMatchObject({
    range: { fromDay: DAY + 5, toDay: DAY + 5 },
    place: { placeKey: 'cafe', visits: 2 },
  });
});

it('has no records without data', () => {
  expect(findRecords(makeTimeline())).toEqual({
    longestTrip: null,
    busiestDay: null,
    newestPlace: null,
  });
});

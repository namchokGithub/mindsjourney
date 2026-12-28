import { expect, it } from 'vitest';
import { localDay } from '@/domain/time';
import type { LatLng } from '@/domain/types';
import { HOUR, makeActivity, makeVisit, T0 } from '@/test-support';
import { buildTrack } from '@/timeline/build-legs';
import { buildView } from './build-view';
import { countModes, groupByDay, listTrips, sortTrips } from './trip-list';
import { findTrips, sameTrips, tripAt } from './trips';

const day = localDay(T0, 0);
const home = { lat: 13.7, lng: 100.5 };
const station = { lat: 13.75, lng: 100.55 };
const work = { lat: 13.9, lng: 100.7 };
const at = (hour: number) => T0 + hour * HOUR;
const visit = (hour: number, placeKey: string, place: LatLng) =>
  makeVisit({ start: at(hour), placeKey, at: place });

const { items, recorded, estimated, flows } = buildView(
  {
    visits: [
      visit(0, 'home', home),
      visit(3, 'work', work),
      visit(5, 'home', home),
      visit(7, 'home', home),
      visit(9, 'work', work),
    ],
    activities: [
      makeActivity({ start: at(1), from: home, to: station, mode: 'walking' }),
      makeActivity({ start: at(2), from: station, to: work, mode: 'train', distanceMeters: 9000 }),
      makeActivity({ start: at(4), from: work, to: home }),
      makeActivity({ start: at(6), from: home, to: home, mode: 'running' }),
      // Starts far from the visit before it.
      makeActivity({ start: at(8), from: { lat: 15, lng: 101 }, to: work }),
    ],
    pathBlocks: [],
  },
  buildTrack([]),
  { fromDay: day, toDay: day },
  [],
);

it('joins all legs between two visits into one trip', () => {
  const trip = tripAt(items, 2)!;
  expect(trip).toEqual(tripAt(items, 1));
  expect(trip).toMatchObject({
    first: 1,
    last: 2,
    from: { placeKey: 'home' },
    to: { placeKey: 'work' },
    start: at(1),
    end: at(3),
    distanceMeters: 10_000,
  });
  expect(tripAt(items, 0)).toBeNull();
  expect(findTrips(items)).toHaveLength(4);
});

it('counts trips between the same places in both directions, like the flow map', () => {
  const trips = findTrips(items);
  expect(sameTrips(items, trips[0]).map(({ start }) => start)).toEqual([at(4), at(1)]);
  expect(sameTrips(items, trips[0])).toHaveLength(flows[0].trips);
});

it('does not count round trips and trips with an unknown end', () => {
  const [, , round, unknown] = findTrips(items);
  expect(sameTrips(items, round)).toEqual([]);
  expect(sameTrips(items, unknown)).toEqual([]);
});

it('links each segment to its leg', () => {
  expect(recorded.items).toHaveLength(0);
  expect(estimated.items).toHaveLength(estimated.modes.length);
  expect([...new Set(estimated.items)]).toEqual([1, 2, 4, 6, 8]);
});

it('lists trips by day or by distance, with their transport modes', () => {
  const trips = listTrips(items);
  // The train has the most distance in the first trip.
  expect(trips[0].modes).toEqual(['train', 'walking']);
  expect(countModes(trips)).toEqual([
    { mode: 'car', trips: 2 },
    { mode: 'train', trips: 1 },
    { mode: 'walking', trips: 1 },
    { mode: 'running', trips: 1 },
  ]);
  expect(sortTrips(trips, 'newest').map(({ start }) => start)).toEqual([
    at(8),
    at(6),
    at(4),
    at(1),
  ]);
  // Equal distances: the newest first.
  expect(sortTrips(trips, 'longest').map(({ start }) => start)).toEqual([
    at(1),
    at(8),
    at(6),
    at(4),
  ]);
  const later = { ...trips[0], day: day + 1 };
  expect(
    groupByDay([later, ...trips]).map(({ day: each, trips }) => [each - day, trips.length]),
  ).toEqual([
    [1, 1],
    [0, 4],
  ]);
});

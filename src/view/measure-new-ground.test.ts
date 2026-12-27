import { expect, it } from 'vitest';
import { localDay } from '@/domain/time';
import type { Activity, LatLng, TransportMode, Visit } from '@/domain/types';
import { HOUR, T0, makeActivity, makeBlock, makeVisit } from '@/test-support';
import { buildTrack } from '@/timeline/build-legs';
import { buildView } from './build-view';
import { measureNewGround } from './measure-new-ground';

const DAY = localDay(T0, 0);
const HOME = { lat: 13, lng: 100 };
/** About 22 km north of home. */
const NORTH = { lat: 13.2, lng: 100 };
const EAST = { lat: 13, lng: 100.2 };

/** A recorded trip along a straight line, some days after the first one. */
function makeTrip(day: number, from: LatLng, to: LatLng, mode: TransportMode = 'car') {
  const activity = makeActivity({ start: T0 + day * 24 * HOUR, from, to, mode });
  const middle = { lat: (from.lat + to.lat) / 2, lng: (from.lng + to.lng) / 2 };
  return { activity, block: makeBlock([[day * 24 * 60 + 30, middle.lat, middle.lng]]) };
}

function measure(
  trips: { activity: Activity; block: ReturnType<typeof makeBlock> }[],
  { visits = [] as Visit[], fromDay = 10, hidden = [] as TransportMode[] } = {},
) {
  const activities = trips.map(({ activity }) => activity);
  const timeline = { visits, activities, pathBlocks: trips.map(({ block }) => block) };
  const track = buildTrack(timeline.pathBlocks);
  const range = { fromDay: DAY + fromDay, toDay: DAY + 20 };
  return {
    newKm2: measureNewGround(timeline, track, range, hidden),
    km2: buildView(timeline, track, range, hidden).explored.km2,
  };
}

it('has no answer without data before the range', () => {
  expect(measure([makeTrip(12, HOME, NORTH)]).newKm2).toBeNull();
});

it('finds nothing new on a known road, also when it is used more often now', () => {
  const again = Array.from({ length: 9 }, (_, i) => makeTrip(10 + i, NORTH, HOME));
  const { newKm2, km2 } = measure([makeTrip(0, HOME, NORTH), ...again]);
  expect(km2).toBeGreaterThan(40);
  expect(newKm2).toBe(0);
});

it('counts only the part of the area that is new', () => {
  const { newKm2, km2 } = measure([
    makeTrip(0, HOME, NORTH),
    makeTrip(11, HOME, NORTH),
    makeTrip(12, HOME, EAST),
  ]);
  // One of two roads of the same length. The first part of it is close to home.
  expect(newKm2! / km2).toBeGreaterThan(0.42);
  expect(newKm2! / km2).toBeLessThan(0.52);
});

it('counts a road as known when the user took it with a mode that is hidden now', () => {
  const trips = [makeTrip(0, HOME, NORTH, 'bus'), makeTrip(11, HOME, NORTH)];
  expect(measure(trips, { hidden: ['bus'] }).newKm2).toBe(0);
});

it('finds no new ground with a hidden mode', () => {
  const trips = [makeTrip(0, HOME, NORTH), makeTrip(11, HOME, EAST, 'bus')];
  expect(measure(trips, { hidden: ['bus'] }).newKm2).toBe(0);
});

it('does not count longer stays at a known place, but a new place', () => {
  const stay = (day: number, placeKey: string, at: LatLng, hours: number) => {
    const start = T0 + day * 24 * HOUR;
    return makeVisit({ start, end: start + hours * HOUR, placeKey, at });
  };
  const known = [stay(0, 'home', HOME, 1), stay(11, 'home', HOME, 40)];
  expect(measure([], { visits: known }).newKm2).toBe(0);
  const { newKm2 } = measure([], { visits: [...known, stay(14, 'hotel', NORTH, 30)] });
  expect(newKm2! / (Math.PI * 2 ** 2)).toBeCloseTo(1, 1);
});

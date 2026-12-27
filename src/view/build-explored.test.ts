import { expect, it } from 'vitest';
import { GLOBE_RADIUS, toUnit } from '@/domain/geo';
import { type LatLng, type TransportMode, TRANSPORT_MODES } from '@/domain/types';
import { buildExplored } from './build-explored';
import type { JourneyItem, PlaceSummary, SegmentSet } from './types';

/** Degrees of latitude in 100 km. */
const NORTH_100_KM = 100 / 111.195;

function makeSet(lines: [LatLng, LatLng, TransportMode?][], trips = 1): SegmentSet {
  return {
    positions: Float32Array.from(
      lines.flatMap(([a, b]) =>
        [a, b].flatMap(({ lat, lng }) => toUnit(lat, lng).map((value) => value * GLOBE_RADIUS)),
      ),
    ),
    distances: new Float32Array(lines.length * 2),
    starts: Float64Array.from(lines, (_, i) => i),
    ends: Float64Array.from(lines, (_, i) => i + 1),
    modes: Uint8Array.from(lines, ([, , mode = 'car']) => TRANSPORT_MODES.indexOf(mode)),
    items: Uint32Array.from(lines, (_, i) => i),
    trips: new Float32Array(lines.length).fill(trips),
  };
}

const areaOf = (...lines: [LatLng, LatLng, TransportMode?][]) =>
  buildExplored(makeSet(lines), [], []).km2;
const within = (value: number, expected: number, share: number) =>
  expect(Math.abs(value / expected - 1)).toBeLessThan(share);

it.each([0, 13.75, 65])('measures a strip of 1 km along a 100 km route at latitude %i', (lat) => {
  within(
    areaOf([
      { lat, lng: 100 },
      { lat: lat + NORTH_100_KM, lng: 100 },
    ]),
    100.8,
    0.1,
  );
});

it('measures an east-west route across the antimeridian', () => {
  within(
    areaOf([
      { lat: 0, lng: 179.55 },
      { lat: 0, lng: -179.55 },
    ]),
    100.8,
    0.1,
  );
});

it('counts the same road once', () => {
  const a = { lat: 13, lng: 100 };
  const b = { lat: 13.2, lng: 100.1 };
  within(areaOf([a, b], [b, a], [a, b]), areaOf([a, b]), 0.02);
});

it('ignores the path of a flight but keeps both ends of the trip', () => {
  const from = { lat: 13, lng: 100 };
  const to = { lat: 35, lng: 139 };
  const flight: JourneyItem = {
    kind: 'leg',
    mode: 'flight',
    start: 0,
    end: 1,
    utcOffsetMinutes: 0,
    distanceMeters: 0,
    cap: { center: toUnit(24, 120), radius: 0.4 },
    from: { at: from, placeKey: null },
    to: { at: to, placeKey: null },
  };
  const { km2, starts } = buildExplored(makeSet([[from, to, 'flight']]), [flight], []);
  expect([...starts]).toEqual([0, 1]);
  expect(km2).toBeGreaterThan(1);
  expect(km2).toBeLessThan(2.4);
});

it.each([
  [2, 1],
  [8, 2],
  [500, 3],
])('makes a road with %i trips %i km wide', (trips, widthKm) => {
  const road = makeSet(
    [
      [
        { lat: 13, lng: 100 },
        { lat: 13 + NORTH_100_KM, lng: 100 },
      ],
    ],
    trips,
  );
  within(buildExplored(road, [], []).km2, 100 * widthKm, 0.06);
});

const HOUR = 3_600_000;
const HOME: PlaceSummary = {
  placeKey: 'home',
  at: { lat: 13, lng: 100 },
  kind: 'home',
  countryCode: null,
  nearestCity: null,
  visits: 2,
  milliseconds: 0,
  firstVisit: 0,
};
const stay = (startHour: number, endHour: number): JourneyItem => ({
  kind: 'visit',
  placeKey: 'home',
  start: startHour * HOUR,
  end: endHour * HOUR,
  utcOffsetMinutes: 0,
  cap: { center: toUnit(13, 100), radius: 0 },
});
const circle = (radiusKm: number) => Math.PI * radiusKm ** 2;

it('gives a place more ground for every hour, up to 2 km', () => {
  const areaAfter = (...stays: JourneyItem[]) => buildExplored(makeSet([]), stays, [HOME]).km2;
  within(areaAfter(stay(0, 0.1)), circle(0.51), 0.1);
  within(areaAfter(stay(0, 30)), circle(2), 0.05);
  within(areaAfter(stay(0, 10), stay(20, 40)), circle(2), 0.05);
  within(areaAfter(stay(0, 9000)), circle(2), 0.05);
});

it('lets a place grow from visit to visit', () => {
  const { radiiKm } = buildExplored(makeSet([]), [stay(0, 6), stay(10, 34)], [HOME]);
  expect([...radiiKm]).toEqual([0.5, 1, 1, 2]);
});

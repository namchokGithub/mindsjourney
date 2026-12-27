import { expect, it } from 'vitest';
import { GLOBE_RADIUS, toUnit } from '@/domain/geo';
import { type LatLng, type TransportMode, TRANSPORT_MODES } from '@/domain/types';
import { buildExplored } from './build-explored';
import type { JourneyItem, SegmentSet } from './types';

/** Degrees of latitude in 100 km. */
const NORTH_100_KM = 100 / 111.195;

function makeSet(lines: [LatLng, LatLng, TransportMode?][]): SegmentSet {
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
    trips: new Float32Array(lines.length),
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

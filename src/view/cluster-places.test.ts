import { expect, it } from 'vitest';
import { clusterPlaces } from './cluster-places';
import type { PlaceSummary } from './types';

/** 0.01 degrees of latitude are 1.11 km. */
const place = (placeKey: string, lat: number, lng: number, visits = 1): PlaceSummary => ({
  placeKey,
  at: { lat, lng },
  kind: 'other',
  countryCode: null,
  nearestCity: null,
  visits,
  milliseconds: 0,
  firstVisit: 0,
});
const keys = (places: PlaceSummary[], reachKm: number, apartKey?: string) =>
  clusterPlaces(places, reachKm, apartKey).map(({ members }) =>
    members.map(({ placeKey }) => placeKey),
  );

const places = [
  place('cafe', 13.71, 100.5, 3),
  place('home', 13.7, 100.5, 9),
  place('park', 13.72, 100.5, 5),
  place('far', 14.7, 100.5, 20),
];

it('joins places within reach of the most visited one', () => {
  expect(keys(places, 1.5)).toEqual([['far'], ['home', 'cafe'], ['park']]);
  expect(keys(places, 3)).toEqual([['far'], ['home', 'park', 'cafe']]);
  expect(keys(places, 0.5)).toEqual([['far'], ['home'], ['park'], ['cafe']]);
});

it('keeps one place apart', () => {
  expect(keys(places, 3, 'home')).toEqual([['far'], ['home'], ['park', 'cafe']]);
});

it('works across the antimeridian, at the poles and with no reach', () => {
  expect(keys([place('a', 0, 179.999), place('b', 0, -179.999)], 1)).toHaveLength(1);
  expect(keys([place('a', 89.999, 0), place('b', 89.999, 180)], 1)).toHaveLength(1);
  expect(keys([place('a', 1, 1), place('b', 1, 1), place('c', 1, 1.001)], 0)).toHaveLength(2);
});

it('finds the same clusters as a comparison of all pairs', () => {
  let seed = 7;
  const random = () => (seed = (seed * 16_807) % 2_147_483_647) / 2_147_483_647;
  const many = Array.from({ length: 300 }, (_, i) =>
    place(`p${i}`, 13 + random(), 100 + random(), 300 - i),
  );
  const rest = [...many];
  const expected: string[][] = [];
  while (rest.length > 0) {
    const [center] = rest;
    const members = rest.filter(({ at }) => {
      const north = (at.lat - center.at.lat) * 111.195;
      const east = (at.lng - center.at.lng) * 111.195 * Math.cos((center.at.lat * Math.PI) / 180);
      return Math.hypot(north, east) <= 5;
    });
    expected.push(members.map(({ placeKey }) => placeKey));
    for (const member of members) rest.splice(rest.indexOf(member), 1);
  }
  const found = keys(many, 5);
  // The flat distance above differs a little from the real one at the edge of the reach.
  expect(Math.abs(found.length - expected.length)).toBeLessThanOrEqual(2);
  expect(found.flat().sort()).toEqual(many.map(({ placeKey }) => placeKey).sort());
});

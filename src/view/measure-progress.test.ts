import { expect, it } from 'vitest';
import { localDay } from '@/domain/time';
import type { RegionMap } from '@/places/region-lookup';
import { HOUR, T0, makeVisit } from '@/test-support';
import { measureProgress } from './measure-progress';

const DAY = localDay(T0, 0);
/** The region of a place is the whole part of its latitude. */
const MAP: RegionMap = {
  countries: [
    { code: 'AA', continent: 'Asia', kind: 'province', regionNames: ['North', 'East', 'Center'] },
    { code: 'BB', continent: 'Asia', kind: 'region', regionNames: ['Only'] },
    { code: 'CC', continent: 'Europe', kind: 'region', regionNames: ['One', 'Two'] },
  ],
  regionAt: (_code, { lat }) => (lat < 0 ? null : Math.floor(lat)),
};
const visit = (day: number, countryCode: string | null, lat: number, fields = {}) =>
  makeVisit({
    start: T0 + day * 24 * HOUR,
    placeKey: `${countryCode} ${lat}`,
    countryCode,
    at: { lat, lng: 0 },
    ...fields,
  });

it('counts countries and regions with a visit, in the order of the first one', () => {
  const visits = [
    visit(5, 'AA', 0.5),
    visit(2, 'AA', 2.5),
    visit(3, 'AA', 2.7),
    visit(4, 'CC', 1.5),
    visit(4, 'BB', 0.5, { level: 1 }),
    visit(4, null, 0.5),
  ];
  expect(measureProgress(visits, MAP)).toEqual({
    continents: [
      { name: 'Asia', visited: 1, total: 2 },
      { name: 'Europe', visited: 1, total: 1 },
    ],
    countries: [
      {
        code: 'AA',
        kind: 'province',
        visits: 3,
        firstDay: DAY + 2,
        visited: [
          { name: 'Center', visits: 2, firstDay: DAY + 2 },
          { name: 'North', visits: 1, firstDay: DAY + 5 },
        ],
        missing: ['East'],
      },
      {
        code: 'CC',
        kind: 'region',
        visits: 1,
        firstDay: DAY + 4,
        visited: [{ name: 'Two', visits: 1, firstDay: DAY + 4 }],
        missing: ['One'],
      },
    ],
  });
});

it('counts the country when a visit is in none of its regions', () => {
  const { countries } = measureProgress([visit(0, 'BB', -1)], MAP);
  expect(countries).toMatchObject([{ code: 'BB', visits: 1, visited: [], missing: ['Only'] }]);
});

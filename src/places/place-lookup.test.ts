import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { decodeCountries, decodeLines, parseCities } from './map-files';
import { createPlaceLookup } from './place-lookup';

const read = (name: string) => readFileSync(new URL(`../../public/map/${name}`, import.meta.url));
const countries = decodeCountries(
  JSON.parse(read('countries.json').toString()),
  decodeLines(new Uint8Array(read('countries.bin'))),
);
const lookup = createPlaceLookup(
  countries,
  parseCities(JSON.parse(read('cities.json').toString())),
);

describe('place lookup on the bundled map', () => {
  it.each([
    ['Paris, whose ISO_A2 is -99 in the source', 48.8566, 2.3522, 'FR', 'Paris'],
    ['Oslo', 59.9139, 10.7522, 'NO', 'Oslo'],
    ['Poipet, on the Cambodian side of the border', 13.655, 102.575, 'KH', null],
    ['Aranyaprathet, on the Thai side', 13.69, 102.5, 'TH', null],
    ['Maseru, inside the hole of South Africa', -29.31, 27.48, 'LS', 'Maseru'],
  ])('finds %s', (_name, lat, lng, countryCode, city) => {
    const result = lookup({ lat, lng });
    expect(result.countryCode).toBe(countryCode);
    if (city) expect(result.nearestCity).toBe(city);
  });

  it('has one country for every code', () => {
    expect(new Set(countries.map(({ code }) => code)).size).toBe(countries.length);
    expect(countries.find(({ code }) => code === 'AU')?.name).toBe('Australia');
  });

  it('finds nothing in the open sea', () => {
    expect(lookup({ lat: 0, lng: -150 })).toEqual({ countryCode: null, nearestCity: null });
  });

  it('uses the nearest city just off a simplified coast', () => {
    expect(lookup({ lat: 7.8, lng: 98.25 }).countryCode).toBe('TH');
  });
});

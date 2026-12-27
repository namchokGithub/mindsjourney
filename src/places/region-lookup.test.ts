import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { decodeRegionPack } from './region-lookup';

const file = readFileSync(new URL('../../public/map/regions-world-1.pack', import.meta.url));
const { countries, regionAt } = decodeRegionPack(new Uint8Array(file).buffer);
const countryOf = (code: string) => countries.find((country) => country.code === code)!;

it.each([
  ['the middle of Bangkok', 'TH', 13.7563, 100.5018, 'Bangkok'],
  ['Chiang Mai', 'TH', 18.7883, 98.9853, 'Chiang Mai'],
  ['Phuket, an island', 'TH', 7.95, 98.34, 'Phuket'],
  ['a pier outside the simplified coast', 'TH', 12.917, 100.845, 'Chon Buri'],
  ['Kyoto', 'JP', 35.0116, 135.7681, 'Kyōto'],
  ['Paris, whose country has no plain code', 'FR', 48.8566, 2.3522, 'Paris'],
])('finds the region of %s', (_name, code, lat, lng, name) => {
  const index = regionAt(code, { lat, lng });
  expect(index === null ? null : countryOf(code).regionNames[index]).toBe(name);
});

it('finds nothing far from the country', () => {
  expect(regionAt('TH', { lat: 48.8566, lng: 2.3522 })).toBeNull();
  expect(regionAt('??', { lat: 13.7563, lng: 100.5018 })).toBeNull();
});

it('has every province of Thailand, and names that tell regions apart', () => {
  expect(countryOf('TH')).toMatchObject({ kind: 'province', continent: 'Asia' });
  expect(new Set(countryOf('TH').regionNames).size).toBe(77);
  expect(countryOf('UA').regionNames.filter((name) => name === 'Kyiv').length).toBeLessThan(2);
});

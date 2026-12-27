import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { toLatLng } from '@/domain/geo';
import { readCellPack, unzip } from './cell-pack';
import { POI_KINDS, type Poi, type PoiKind, candidatesAt, decodePois } from './poi-cells';

const CELL = { x: 10_048_000, y: 1_376_000, size: 8000 };
const poi = (name: string, kind: PoiKind, isNotable: boolean, order: number): Poi => ({
  name,
  kind,
  isNotable,
  unit: [1, 0, 0],
  order,
});
const namesOf = (pois: Poi[]) => pois.map(({ name }) => name);

it('reads the places of a cell', () => {
  const bytes = new TextEncoder().encode(
    JSON.stringify([
      ['temple', 1, 100, 200, 'Test Temple'],
      ['cafe', 0, 0, 0, 'กาแฟ'],
    ]),
  );
  const [temple, cafe] = decodePois(bytes, CELL);
  expect(temple).toMatchObject({ name: 'Test Temple', kind: 'temple', isNotable: true, order: 0 });
  expect(toLatLng(temple.unit).lat).toBeCloseTo(13.762, 5);
  expect(toLatLng(temple.unit).lng).toBeCloseTo(100.481, 5);
  expect(cafe).toMatchObject({ name: 'กาแฟ', kind: 'cafe', isNotable: false, order: 1 });
});

it('shows only important places from far away', () => {
  const cell = [
    poi('Museum', 'sight', true, 0),
    poi('Small shrine', 'sight', false, 1),
    poi('Noodles', 'food', false, 2),
  ];
  expect(namesOf(candidatesAt([cell], 100))).toEqual([]);
  expect(namesOf(candidatesAt([cell], 30))).toEqual(['Museum']);
  expect(namesOf(candidatesAt([cell], 5))).toEqual(['Museum', 'Small shrine']);
  expect(namesOf(candidatesAt([cell], 2))).toEqual(['Museum', 'Small shrine', 'Noodles']);
});

it('mixes the everyday places of all cells', () => {
  const west = [poi('A', 'food', false, 0), poi('B', 'shop', false, 1)];
  const east = [poi('Station', 'station', false, 5), poi('C', 'cafe', false, 0)];
  expect(namesOf(candidatesAt([west, east], 2))).toEqual(['Station', 'A', 'C', 'B']);
});

it('knows every kind in the pack that the app ships', async () => {
  const { size, find } = await readCellPack(
    new Blob([readFileSync('public/map/places-thailand-1.pack')]),
  );
  // The old town of Bangkok.
  const [column, row] = [100.4914, 13.7516].map((value) => Math.floor((value * 1e5) / size));
  const square = { x: column * size, y: row * size, size };
  const pois = decodePois(await unzip(find(column, row)!), square);
  expect(pois.length).toBeGreaterThan(100);
  for (const { kind } of pois) expect(POI_KINDS).toHaveProperty(kind);
});

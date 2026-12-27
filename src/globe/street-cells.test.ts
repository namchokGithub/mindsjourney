import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { GLOBE_RADIUS, haversineKm, toLatLng } from '@/domain/geo';
import { centerOf, readCellPack, unzip } from './cell-pack';
import { decodeStreets } from './street-cells';

const CELL = { x: 10_050_000, y: 1_375_000, size: 2000 };

/** One byte per number is enough here. A signed value v is 2v, or -2v - 1 below zero. */
function encode(names: string[], lines: number[][]): Uint8Array {
  const json = new TextEncoder().encode(JSON.stringify(names));
  return Uint8Array.from([json.length, ...json, ...lines.flat()]);
}

it('reads the lines of a cell', () => {
  // From 10 steps east to 40 steps east and 5 steps south of the corner.
  const { positions, levels, names } = decodeStreets(encode([], [[3, 0, 2, 20, 0, 60, 9]]), CELL);
  expect([...levels]).toEqual([3]);
  expect(names).toEqual([]);
  const center = centerOf(CELL);
  const pointAt = (offset: number) =>
    toLatLng([0, 1, 2].map((k) => (positions[offset + k] + center[k]) / GLOBE_RADIUS) as never);
  expect(pointAt(0).lng).toBeCloseTo(100.5001, 5);
  expect(pointAt(0).lat).toBeCloseTo(13.75, 5);
  expect(pointAt(3).lng).toBeCloseTo(100.5004, 5);
  expect(pointAt(3).lat).toBeCloseTo(13.74995, 5);
});

it('puts a name in the middle of its road, along its direction', () => {
  // Five steps of 63 east, about 340 m.
  const line = [1, 1, 6, 0, 0, ...Array.from({ length: 5 }, () => [126, 0]).flat()];
  const { names } = decodeStreets(encode(['Test Road'], [line]), CELL);
  expect(names).toHaveLength(1);
  const [{ text, level, ends, meters }] = names;
  expect([text, level]).toEqual(['Test Road', 1]);
  expect(meters).toBeCloseTo(340, -1);
  const [a, b] = ends.map(toLatLng);
  expect(haversineKm(a, b) * 1000).toBeCloseTo(120, 0);
  expect((a.lng + b.lng) / 2).toBeCloseTo(100.501575, 5);
});

it('finds the cells of the packs that the app ships', async () => {
  // Democracy Monument in Bangkok, Tha Phae Gate in Chiang Mai, and open sea.
  const squares = [
    { lat: 13.7567, lng: 100.5018, hasRoads: true },
    { lat: 18.7877, lng: 98.9931, hasRoads: true },
    { lat: 10, lng: 101.5, hasRoads: false },
  ];
  for (const tier of ['main', 'local']) {
    const file = readFileSync(`public/map/streets-thailand-${tier}-1.pack`);
    const { size, find } = await readCellPack(new Blob([file]));
    for (const { lat, lng, hasRoads } of squares) {
      const [column, row] = [lng, lat].map((value) => Math.floor((value * 1e5) / size));
      const data = find(column, row);
      expect(data !== null).toBe(hasRoads);
      if (!data) continue;
      const square = { x: column * size, y: row * size, size };
      const { positions, levels, names } = decodeStreets(await unzip(data), square);
      expect(levels.length).toBeGreaterThan(100);
      expect(names.length).toBeGreaterThan(10);
      expect(positions.length).toBe(levels.length * 6);
    }
  }
});

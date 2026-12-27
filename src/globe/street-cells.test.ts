import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect, it } from 'vitest';
import { GLOBE_RADIUS, haversineKm, toLatLng } from '@/domain/geo';
import { centerOf, decodeStreets, readStreetPack } from './street-cells';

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

it('reads every cell of the pack that the app ships', async () => {
  const pack = new Blob([readFileSync('public/map/streets-bangkok-1.pack')]);
  const cells = await readStreetPack(pack);
  expect(cells.length).toBeGreaterThan(500);
  for (const cell of cells) {
    const bytes = gunzipSync(new Uint8Array(await cell.data.arrayBuffer()));
    const { positions, levels } = decodeStreets(bytes, cell);
    expect(positions.length).toBe(levels.length * 6);
    expect(Math.max(...positions.map(Math.abs))).toBeLessThan(1);
  }
});

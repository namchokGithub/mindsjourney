import { expect, it } from 'vitest';
import { pickLine } from './pick-line';

// Looks along the z axis. One unit in the scene is one pixel, and the middle of the window is 0, 0.
const projection = {
  matrix: [0.01, 0, 0, 0, 0, 0.01, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
  camera: [0, 0, 300] as [number, number, number],
  width: 200,
  height: 200,
};
const line = (x1: number, y1: number, x2: number, y2: number, z = 99) => [x1, y1, z, x2, y2, z];
const pick = (lines: number[][], x: number, y: number, count = lines.length) =>
  pickLine(lines.flat(), count, projection, x, y, 10);

it('picks the nearest line within reach', () => {
  const lines = [line(-50, 0, 50, 0), line(-50, 8, 50, 8)];
  expect(pick(lines, 100, 97)).toEqual({ index: 0, pixels: 3 });
  expect(pick(lines, 100, 93)?.index).toBe(1);
  expect(pick(lines, 100, 130)).toBeNull();
  expect(pick(lines, 165, 100)).toBeNull();
});

it('ignores lines behind the globe and lines that are not drawn yet', () => {
  expect(pick([line(-50, 0, 50, 0, -99)], 100, 100)).toBeNull();
  expect(pick([line(-50, 0, 50, 0)], 100, 100, 0)).toBeNull();
});

it('picks the last of two equal lines', () => {
  expect(pick([line(-50, 0, 50, 0), line(-50, 0, 50, 0)], 100, 100)?.index).toBe(1);
});

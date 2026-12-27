import { expect, it } from 'vitest';
import { placeArrow } from './arrow-place';

const area = { left: 0, top: 100, right: 400, bottom: 500 };

it('stands at the edge in the direction of the vehicle', () => {
  const right = placeArrow(1000, 0, area, []);
  expect(right.x).toBeGreaterThan(350);
  expect(right.x).toBeLessThan(400);
  expect(right).toMatchObject({ y: 300, angle: 0 });
  const up = placeArrow(0, -5, area, []);
  expect(up.x).toBe(200);
  expect(up.y).toBeLessThan(150);
  expect(up.y).toBeGreaterThan(100);
});

it('moves toward the middle when a control is in the way', () => {
  const strip = { left: 340, top: 200, right: 390, bottom: 400 };
  const { x, y } = placeArrow(1, 0, area, [strip]);
  expect(x).toBeLessThan(strip.left - 20);
  expect(x).toBeGreaterThan(200);
  expect(y).toBe(300);
});

it('stays in the middle of an area that is too small', () => {
  const low = { left: 0, top: 100, right: 400, bottom: 130 };
  expect(placeArrow(0, 1, low, [])).toMatchObject({ x: 200, y: 115 });
  const full = { left: 0, top: 0, right: 400, bottom: 500 };
  expect(placeArrow(1, 0, low, [full])).toMatchObject({ x: 200, y: 115 });
});

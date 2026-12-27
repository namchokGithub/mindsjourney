import { expect, it } from 'vitest';
import { TRANSPORT_MODES } from '@/domain/types';
import { modelOf } from './vehicle-models';

it.each(TRANSPORT_MODES)('builds %s on the ground, around its middle, and only once', (mode) => {
  const { shape } = modelOf(mode);
  shape.computeBoundingBox();
  const { min, max } = shape.boundingBox!;
  expect(min.y).toBeGreaterThan(-0.02);
  expect(min.y).toBeLessThan(0.2);
  expect(min.x + max.x).toBeCloseTo(0, 1);
  expect(min.z + max.z).toBeCloseTo(0, 3);
  for (const { array } of Object.values(shape.attributes))
    expect(array.every(Number.isFinite)).toBe(true);
  // A phone draws it at 60 frames per second next to the map.
  expect(shape.attributes.position.count / 3).toBeLessThan(20_000);
  expect(modelOf(mode).shape).toBe(shape);
});

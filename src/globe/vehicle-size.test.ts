import { expect, it } from 'vitest';
import { TRANSPORT_MODES } from '@/domain/types';
import { vehiclePixels } from './vehicle-size';

it('shrinks with the distance and stays between its limits', () => {
  for (const mode of TRANSPORT_MODES) {
    const sizes = [1, 40, 400, 4000, 16_000].map((spanKm) => vehiclePixels(mode, spanKm, 900));
    expect(sizes).toEqual([...sizes].sort((a, b) => b - a));
    for (const window of [320, 900, 3000])
      for (const spanKm of [1, 16_000]) {
        expect(vehiclePixels(mode, spanKm, window)).toBeGreaterThanOrEqual(20);
        expect(vehiclePixels(mode, spanKm, window)).toBeLessThanOrEqual(42);
      }
  }
});

it('gives a train more pixels than a person', () => {
  expect(vehiclePixels('train', 100, 900)).toBeGreaterThan(vehiclePixels('walking', 100, 900));
});

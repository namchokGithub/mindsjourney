import { expect, it } from 'vitest';
import { hideInLine, kmBetween, pointOnEdge } from './hidden-ground';

const circle = { center: { lat: 13.75, lng: 100.5 }, radiusKm: 2 };

it('draws the edge where a route stops', () => {
  const edge = pointOnEdge(circle, 0);
  expect(kmBetween(circle.center, edge)).toBeCloseTo(2, 6);
  const [line] = hideInLine(
    {
      isEstimated: false,
      points: [
        [100.6, 13.75],
        [100.5, 13.75],
      ],
      times: [0, 1000],
    },
    circle,
  );
  const [lng, lat] = line.points.at(-1)!;
  expect(kmBetween(edge, { lat, lng })).toBeLessThan(0.001);
});

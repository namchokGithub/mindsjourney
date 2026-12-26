import { expect, it } from 'vitest';
import { localDay } from '@/domain/time';
import type { LatLng, TransportMode } from '@/domain/types';
import { HOUR, T0, makeActivity, makeVisit } from '@/test-support';
import { buildTrack } from '@/timeline/build-legs';
import { MAX_FLOWS } from './build-flows';
import { buildView } from './build-view';

/** Places 11 km apart along a meridian. */
const at = (place: number): LatLng => ({ lat: 10 + place / 10, lng: 100 });
type Step = number | [from: number, to: number, mode?: TransportMode];

/** A number is a visit and a pair is a leg. Each step takes one hour. */
function flowsOf(steps: Step[], hiddenModes: TransportMode[] = []) {
  const visits = steps.flatMap((step, i) =>
    typeof step === 'number'
      ? [makeVisit({ start: T0 + i * HOUR, placeKey: `p${step}`, at: at(step) })]
      : [],
  );
  const activities = steps.flatMap((step, i) => {
    if (typeof step === 'number') return [];
    const [from, to, mode = 'car'] = step;
    return [makeActivity({ start: T0 + i * HOUR, from: at(from), to: at(to), mode })];
  });
  const range = { fromDay: localDay(T0, 0), toDay: localDay(T0 + steps.length * HOUR, 0) };
  const timeline = { visits, activities, pathBlocks: [] };
  return buildView(timeline, buildTrack([]), range, hiddenModes).flows.map(
    ({ from, to, trips }) => [from.placeKey, to.placeKey, trips],
  );
}

it('counts both directions together and puts the most frequent pair first', () => {
  expect(flowsOf([3, [3, 1], 1, [1, 2], 2, [2, 1], 1])).toEqual([
    ['p1', 'p2', 2],
    ['p1', 'p3', 1],
  ]);
});

it('counts several legs between two visits as one trip', () => {
  expect(flowsOf([1, [1, 2, 'walking'], [2, 5, 'train'], [5, 6, 'walking'], 6])).toEqual([
    ['p1', 'p6', 1],
  ]);
});

it('ignores round trips, gaps, and legs that end somewhere else', () => {
  expect(flowsOf([1, [1, 1], 1, 2, [2, 4], 6, [7, 8], 8])).toEqual([]);
});

it('ignores trips with a hidden mode', () => {
  expect(flowsOf([1, [1, 2, 'bus'], 2, [2, 3], 3], ['bus'])).toEqual([['p2', 'p3', 1]]);
});

it('keeps only the most frequent pairs', () => {
  const steps = Array.from({ length: MAX_FLOWS + 5 }, (_, i): Step[] => [i, [i, i + 1]]).flat();
  const flows = flowsOf([0, [0, 1], 1, [1, 0], ...steps]);
  expect(flows).toHaveLength(MAX_FLOWS);
  expect(flows[0]).toEqual(['p0', 'p1', 3]);
});

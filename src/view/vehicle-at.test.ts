import { expect, it } from 'vitest';
import { localDay } from '@/domain/time';
import { HOUR, T0, makeActivity, makeVisit } from '@/test-support';
import { buildTrack } from '@/timeline/build-legs';
import { durationOf } from '@/timeline/build-schedule';
import { buildView } from './build-view';
import { vehicleAt } from './vehicle-at';

const day = localDay(T0, 0);
const viewOf = (fields: object) =>
  buildView(
    { visits: [], activities: [], pathBlocks: [], ...fields },
    buildTrack([]),
    { fromDay: day, toDay: day },
    [],
  );
const WEST = { lat: 0, lng: 100 };
const EAST = { lat: 0, lng: 101 };
const NORTH = { lat: 1, lng: 101 };

it('points along the route with the vehicle of the leg', () => {
  const view = viewOf({
    activities: [
      makeActivity({ from: WEST, to: EAST, mode: 'car' }),
      makeActivity({ start: T0 + HOUR, from: EAST, to: NORTH, mode: 'train' }),
    ],
  });
  const { seconds } = view.schedule;
  const car = vehicleAt(view, seconds[1] / 2)!;
  expect(car.mode).toBe('car');
  expect(car.heading![1]).toBeCloseTo(0, 3);
  const train = vehicleAt(view, (seconds[1] + seconds[2]) / 2)!;
  expect(train.mode).toBe('train');
  expect(train.heading![1]).toBeCloseTo(1, 2);
});

it('waits at a visit with the vehicle that arrived, and before the first leg with the next one', () => {
  const view = viewOf({
    visits: [
      makeVisit({ start: T0, end: T0 + HOUR, at: WEST }),
      makeVisit({ start: T0 + 2 * HOUR, at: EAST }),
    ],
    activities: [
      makeActivity({ start: T0 + HOUR, from: WEST, to: EAST, mode: 'bus' }),
      makeActivity({ start: T0 + 4 * HOUR, from: EAST, to: NORTH, mode: 'walking' }),
    ],
  });
  expect(vehicleAt(view, 0.1)?.mode).toBe('bus');
  const waiting = vehicleAt(view, view.schedule.seconds[2] + 0.1)!;
  expect(waiting.mode).toBe('bus');
  expect(waiting.heading![1]).toBeCloseTo(0, 3);
  expect(vehicleAt(view, durationOf(view.schedule))?.mode).toBe('walking');
});

it('has no direction without a move, and no vehicle without a leg', () => {
  const still = viewOf({ activities: [makeActivity({ from: WEST, to: WEST })] });
  expect(vehicleAt(still, 0.1)?.heading).toBeNull();
  expect(vehicleAt(viewOf({ visits: [makeVisit()] }), 0.1)).toBeNull();
});

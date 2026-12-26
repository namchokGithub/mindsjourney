import { expect, it } from 'vitest';
import {
  GLOBE_RADIUS,
  angleBetween,
  capOf,
  haversineKm,
  mergeCaps,
  toLatLng,
  toUnit,
} from '@/domain/geo';
import { localDay } from '@/domain/time';
import { HOUR, makeActivity, makeBlock, makeVisit, T0 } from '@/test-support';
import { buildTrack } from '@/timeline/build-legs';
import { durationOf } from '@/timeline/build-schedule';
import { buildView } from './build-view';
import { locate } from './locate';
import { pickItem } from './pick-item';

const day = localDay(T0, 0);
const range = { fromDay: day, toDay: day };
const radiusOf = (p: ArrayLike<number>, i = 0) => Math.hypot(p[i], p[i + 1], p[i + 2]);
const makeTimeline = (fields = {}) => ({ visits: [], activities: [], pathBlocks: [], ...fields });

it('takes the short way across the antimeridian and stays on the surface', () => {
  const ferry = makeActivity({
    from: { lat: 0, lng: 178 },
    to: { lat: 0, lng: -178 },
    mode: 'ferry',
  });
  const { estimated } = buildView(makeTimeline({ activities: [ferry] }), buildTrack([]), range, []);
  let length = 0;
  for (let i = 0; i < estimated.positions.length; i += 6) {
    const p = estimated.positions.subarray(i, i + 6);
    length += Math.hypot(p[3] - p[0], p[4] - p[1], p[5] - p[2]);
    expect(radiusOf(p)).toBeCloseTo(GLOBE_RADIUS, 3);
    expect(radiusOf([(p[0] + p[3]) / 2, (p[1] + p[4]) / 2, (p[2] + p[5]) / 2])).toBeGreaterThan(
      99.999,
    );
  }
  expect((length / GLOBE_RADIUS) * 6371).toBeCloseTo(haversineKm(ferry.from, ferry.to), 0);
});

it('raises an estimated flight and draws a recorded leg flat', () => {
  const flight = makeActivity({
    from: { lat: 13, lng: 100 },
    to: { lat: 35, lng: 140 },
    mode: 'flight',
  });
  const walk = makeActivity({ start: T0 + HOUR, mode: 'walking' });
  const track = buildTrack([makeBlock([[90, 13.8, 100.55]])]);
  const view = buildView(makeTimeline({ activities: [flight, walk] }), track, range, []);
  const heights = [];
  for (let i = 0; i < view.estimated.positions.length; i += 3)
    heights.push(radiusOf(view.estimated.positions, i));
  expect(Math.max(...heights)).toBeGreaterThan(GLOBE_RADIUS * 1.05);
  expect(view.recorded.starts).toHaveLength(2);
});

it('hides a mode from the routes but not from the statistics', () => {
  const activities = [
    makeActivity({ mode: 'car' }),
    makeActivity({ start: T0 + HOUR, mode: 'bus' }),
  ];
  const view = buildView(makeTimeline({ activities }), buildTrack([]), range, ['car']);
  expect(view.items.map((item) => item.kind === 'leg' && item.mode)).toEqual(['bus']);
  expect(view.statistics.modes).toHaveLength(2);
});

it('moves the playhead along the leg, then to the visited place', () => {
  const activity = makeActivity();
  const visit = makeVisit({ start: T0 + HOUR, at: activity.to });
  const view = buildView(
    makeTimeline({ activities: [activity], visits: [visit] }),
    buildTrack([]),
    range,
    [],
  );
  const middle = locate(view, view.schedule.seconds[1] / 2)!;
  expect(toLatLng(middle.position).lat).toBeCloseTo(13.8, 2);
  expect(middle.active).not.toBeNull();
  const end = locate(view, durationOf(view.schedule))!;
  expect(toLatLng(end.position).lng).toBeCloseTo(100.6, 5);
  expect(end.active).toBeNull();
});

it('returns an empty view for a range without data', () => {
  const view = buildView(
    makeTimeline({ visits: [makeVisit()] }),
    buildTrack([]),
    { fromDay: 1, toDay: 2 },
    [],
  );
  expect(view.bounds).toBeNull();
  expect(locate(view, 0)).toBeNull();
});

it('merges circles so that both fit', () => {
  const [a, b, c] = [toUnit(10, 170), toUnit(-5, -170), toUnit(20, 175)];
  const cap = mergeCaps(capOf([a, b])!, capOf([c])!);
  for (const point of [a, b, c])
    expect(angleBetween(cap.center, point)).toBeLessThanOrEqual(cap.radius + 1e-9);
});

it('counts how many trips use the same road', () => {
  const [home, work] = [
    { lat: 13.7, lng: 100.5 },
    { lat: 13.75, lng: 100.55 },
  ];
  const activities = [
    makeActivity({ from: home, to: work, mode: 'car' }),
    makeActivity({ start: T0 + HOUR, from: work, to: home, mode: 'bus' }),
    makeActivity({
      start: T0 + 2 * HOUR,
      from: { lat: 14.5, lng: 101 },
      to: { lat: 14.6, lng: 101 },
      mode: 'car',
    }),
  ];
  const timeline = makeTimeline({ activities });
  const view = buildView(timeline, buildTrack([]), range, []);
  expect(Math.max(...view.estimated.trips)).toBe(2);
  expect(view.maxTrips).toBe(2);
  expect(view.estimated.trips.at(-1)).toBe(1);
  expect(buildView(timeline, buildTrack([]), range, ['bus']).maxTrips).toBe(1);
});

it('counts one trip once when it returns on the same road', () => {
  const there = makeActivity({ mode: 'walking' });
  const track = buildTrack([
    makeBlock([
      [10, 13.75, 100.5],
      [20, 13.76, 100.5],
      [30, 13.75, 100.5],
      [40, 13.76, 100.5],
    ]),
  ]);
  const view = buildView(makeTimeline({ activities: [there] }), track, range, []);
  expect(view.recorded.trips.length).toBeGreaterThan(0);
  expect(view.maxTrips).toBe(1);
});

it('names the ends of a trip after nearby visits only', () => {
  const trip = makeActivity({ start: T0 + HOUR });
  const visits = [
    makeVisit({ placeKey: 'home', at: { lat: 13.751, lng: 100.501 } }),
    makeVisit({ start: T0 + 2 * HOUR, placeKey: 'far', at: { lat: 14.5, lng: 101 } }),
  ];
  const view = buildView(makeTimeline({ activities: [trip], visits }), buildTrack([]), range, []);
  expect(view.items[1]).toMatchObject({
    kind: 'leg',
    from: { placeKey: 'home', at: trip.from },
    to: { placeKey: null, at: trip.to },
  });
});

it('picks a narrow visit from nearby, but keeps the middle of a trip', () => {
  const visits = [0, 2].map((hour) => makeVisit({ start: T0 + hour * HOUR }));
  const trip = makeActivity({ start: T0 + HOUR });
  const view = buildView(makeTimeline({ activities: [trip], visits }), buildTrack([]), range, []);
  const [, start, end] = view.schedule.seconds;
  expect(pickItem(view, start + 0.05, 0.1)?.index).toBe(0);
  expect(pickItem(view, end - 0.05, 0.1)?.index).toBe(2);
  const picked = pickItem(view, end - 0.05, 0.1)!;
  expect(locate(view, picked.seconds)?.itemIndex).toBe(2);
  expect(pickItem(view, start + 0.05, 0)?.index).toBe(1);
  expect(pickItem(view, (start + end) / 2, 100)?.index).toBe(1);
});

it('finds the longest total time at one place', () => {
  const visits = [
    makeVisit({ placeKey: 'home' }),
    makeVisit({ start: T0 + 2 * HOUR, placeKey: 'work', end: T0 + 3.5 * HOUR }),
    makeVisit({ start: T0 + 5 * HOUR, placeKey: 'home' }),
  ];
  const view = buildView(makeTimeline({ visits }), buildTrack([]), range, []);
  expect(view.maxPlaceMilliseconds).toBe(2 * HOUR);
  expect(buildView(makeTimeline(), buildTrack([]), range, []).maxPlaceMilliseconds).toBe(0);
});

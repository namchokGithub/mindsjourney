import { expect, it } from 'vitest';
import { haversineKm, toLatLng } from '@/domain/geo';
import { HIDDEN_RADII_KM, findHiddenCircles, isInCircle } from '@/domain/hidden-ground';
import { localDay } from '@/domain/time';
import type { LatLng, Leg } from '@/domain/types';
import { HOUR, T0, makeActivity, makeBlock, makeVisit } from '@/test-support';
import { buildTrack } from '@/timeline/build-legs';
import { durationOf } from '@/timeline/build-schedule';
import { buildView, findPrivatePlaces } from './build-view';
import { findRecords } from './find-records';
import { hideLegs } from './hide-legs';
import { locate } from './locate';
import { vehicleAt } from './vehicle-at';

const HOME: LatLng = { lat: 10, lng: 20 };
/** In the building next to home. */
const CAFE: LatLng = { lat: 10.0005, lng: 20.0005 };
const MALL: LatLng = { lat: 10.1, lng: 20.1 };
const FAR: LatLng = { lat: 14, lng: 24 };
const HIDDEN_KM = 0.5;
const day = localDay(T0, 0);

const timeline = {
  visits: [
    makeVisit({ placeKey: 'home', kind: 'home', at: HOME, start: T0 }),
    makeVisit({ placeKey: 'mall', at: MALL, start: T0 + 2 * HOUR }),
    makeVisit({ placeKey: 'home', kind: 'home', at: HOME, start: T0 + 4 * HOUR }),
    makeVisit({ placeKey: 'cafe', at: CAFE, start: T0 + 6 * HOUR }),
    makeVisit({ placeKey: 'far', at: FAR, start: T0 + 8 * HOUR }),
  ],
  activities: [
    makeActivity({ start: T0 + HOUR, from: HOME, to: MALL }),
    makeActivity({ start: T0 + 3 * HOUR, from: MALL, to: HOME }),
    makeActivity({ start: T0 + 5 * HOUR, from: HOME, to: CAFE, mode: 'walking' }),
    makeActivity({ start: T0 + 7 * HOUR, from: CAFE, to: FAR, mode: 'flight' }),
  ],
  pathBlocks: [],
};
const track = buildTrack([
  makeBlock([
    [62, 10.0005, 20.0005],
    [70, 10.003, 20.003],
    [90, 10.05, 20.03],
    [330, 10.0002, 20.0002],
  ]),
]);
const viewOf = (isOn: boolean, salt = 'a', radiusKm = HIDDEN_KM) =>
  buildView(timeline, track, { fromDay: day, toDay: day }, [], {
    isOn,
    circles: findHiddenCircles(findPrivatePlaces(timeline.visits), salt, radiusKm),
  });

const pointsOf = (positions: Float32Array): LatLng[] =>
  Array.from({ length: positions.length / 3 }, (_, i) =>
    toLatLng([positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]]),
  );

it('gives the globe no point in a hidden circle but its middle, for any salt', () => {
  for (let i = 0; i < 50; i++) {
    const radiusKm = HIDDEN_RADII_KM[i % HIDDEN_RADII_KM.length];
    const view = viewOf(true, `salt ${i}`, radiusKm);
    const [{ center }] = view.hiddenCircles;
    expect(haversineKm(center, HOME)).toBeGreaterThan(radiusKm * 0.19);
    expect(haversineKm(center, HOME)).toBeLessThan(radiusKm * 0.51);
    const drawn = [
      ...[view.recorded, view.estimated, view.explored].flatMap(({ positions }) =>
        pointsOf(positions),
      ),
      ...view.places.map(({ at }) => at),
      ...view.items.flatMap((item) => (item.kind === 'leg' ? [item.from.at, item.to.at] : [])),
      ...view.flows.flatMap(({ from, to }) => [from.at, to.at]),
      ...view.items.flatMap((item) => (item.kind === 'visit' ? toLatLng(item.cap.center) : [])),
    ];
    for (const at of drawn) {
      const km = haversineKm(center, at);
      // The positions are 32 bit numbers, and the cut uses a flat map.
      expect(km < 0.002 || km > radiusKm * 0.998 - 0.002).toBe(true);
    }
  }
});

it('changes neither the items nor the statistics', () => {
  const [shown, hidden] = [viewOf(false), viewOf(true)];
  expect(hidden.statistics).toEqual(shown.statistics);
  expect(hidden.explored.km2).toBe(shown.explored.km2);
  expect(hidden.schedule).toEqual(shown.schedule);
  expect(hidden.flows.map(({ trips }) => trips)).toEqual(shown.flows.map(({ trips }) => trips));
  const keysOf = ({ items }: typeof shown) =>
    items.map((item) =>
      item.kind === 'visit' ? item.placeKey : [item.from.placeKey, item.to.placeKey],
    );
  expect(keysOf(hidden)).toEqual(keysOf(shown));
  expect(shown.places.some(({ isHidden }) => isHidden)).toBe(false);
  expect(hidden.places.map(({ isHidden = false }) => isHidden)).toEqual([true, false, true, false]);
});

it('gives the records no real position in the circle', () => {
  const { hiddenCircles } = viewOf(true);
  const text = JSON.stringify(findRecords(timeline, hiddenCircles));
  expect(text).toContain(JSON.stringify(hiddenCircles[0].center));
  for (const at of [HOME, CAFE]) expect(text).not.toContain(JSON.stringify(at));
});

it('hides the vehicle in the circle and never puts it at the real place', () => {
  const view = viewOf(true);
  const [{ center }] = view.hiddenCircles;
  const steps = Array.from({ length: 400 }, (_, i) => (durationOf(view.schedule) * i) / 400);
  const states = steps.map((seconds) => {
    const at = locate(view, seconds)!;
    const km = haversineKm(center, toLatLng(at.position));
    expect(km < 0.002 || km > HIDDEN_KM - 0.002).toBe(true);
    expect(vehicleAt(view, seconds)!.isHidden).toBe(at.isHidden);
    // A route that is cut waits at the edge. It does not jump to the middle of the leg.
    if (at.isHidden) expect(km).toBeLessThan(HIDDEN_KM + 0.002);
    return at.isHidden;
  });
  expect(states[0]).toBe(true);
  expect(states).toContain(false);
});

it('uses one circle for a home whose place has another key at each visit', () => {
  const homes = Array.from({ length: 20 }, (_, i) => ({
    placeKey: `home ${i}`,
    at: { lat: 10 + (i % 5) * 0.0003, lng: 20 + (i % 3) * 0.0003 },
  }));
  expect(findHiddenCircles(homes, 'a', HIDDEN_KM)).toHaveLength(1);
  expect(
    findHiddenCircles([...homes, { placeKey: 'work', at: MALL }], 'a', HIDDEN_KM),
  ).toHaveLength(2);
});

it('gives each radius its own direction, so that two of them do not point at the place', () => {
  const bearing = (salt: string, radiusKm: number) => {
    const [{ center }] = findHiddenCircles([{ placeKey: 'home', at: HOME }], salt, radiusKm);
    return Math.atan2(center.lat - HOME.lat, center.lng - HOME.lng);
  };
  const cosines = Array.from({ length: 200 }, (_, i) =>
    Math.cos(bearing(`salt ${i}`, 0.5) - bearing(`salt ${i}`, 8)),
  );
  const mean = cosines.reduce((sum, value) => sum + value, 0) / cosines.length;
  expect(Math.abs(mean)).toBeLessThan(0.2);
});

it('keeps no recorded point of an overlap of two circles', () => {
  const work = { lat: 10.06, lng: 20.05 };
  const circles = findHiddenCircles(
    [
      { placeKey: 'home', at: HOME },
      { placeKey: 'work', at: work },
      { placeKey: 'other home', at: { lat: 9.93, lng: 20.02 } },
    ],
    'a',
    8,
  );
  expect(circles.length).toBeGreaterThan(1);
  // A walk that goes in and out of the circles.
  const count = 4000;
  const coords = Float64Array.from({ length: count * 2 }, (_, i) =>
    i % 2 === 0 ? 10 + 0.2 * Math.sin(i * 0.013) : 20 + 0.2 * Math.cos(i * 0.0171),
  );
  const times = Float64Array.from({ length: count }, (_, i) => T0 + i * 1000);
  const leg = { stretches: [{ kind: 'recorded', times, coords }] } as unknown as Leg;
  const real = new Set<string>();
  for (let i = 0; i < count; i++) {
    const at = { lat: coords[i * 2], lng: coords[i * 2 + 1] };
    if (circles.some((circle) => isInCircle(at, circle))) real.add(`${times[i]}`);
  }
  expect(real.size).toBeGreaterThan(100);
  const kept = hideLegs([leg], circles)[0].stretches.flatMap((stretch) => [...stretch.times]);
  expect(kept.length).toBeGreaterThan(100);
  expect(kept.filter((time) => real.has(`${time}`))).toEqual([]);
});

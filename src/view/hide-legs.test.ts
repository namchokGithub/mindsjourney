import { expect, it } from 'vitest';
import { haversineKm, toLatLng } from '@/domain/geo';
import { HIDDEN_KM, findHiddenCenters } from '@/domain/hidden-ground';
import { localDay } from '@/domain/time';
import type { LatLng } from '@/domain/types';
import { HOUR, T0, makeActivity, makeBlock, makeVisit } from '@/test-support';
import { buildTrack } from '@/timeline/build-legs';
import { durationOf } from '@/timeline/build-schedule';
import { buildView, findPrivatePlaces } from './build-view';
import { findRecords } from './find-records';
import { locate } from './locate';
import { vehicleAt } from './vehicle-at';

const HOME: LatLng = { lat: 10, lng: 20 };
/** In the building next to home. */
const CAFE: LatLng = { lat: 10.0005, lng: 20.0005 };
const MALL: LatLng = { lat: 10.1, lng: 20.1 };
const FAR: LatLng = { lat: 14, lng: 24 };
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
const viewOf = (isOn: boolean, salt = 'a') =>
  buildView(timeline, track, { fromDay: day, toDay: day }, [], {
    isOn,
    centers: findHiddenCenters(findPrivatePlaces(timeline.visits), salt),
  });

const pointsOf = (positions: Float32Array): LatLng[] =>
  Array.from({ length: positions.length / 3 }, (_, i) =>
    toLatLng([positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]]),
  );

it('gives the globe no point in a hidden circle but its middle, for any salt', () => {
  for (let i = 0; i < 50; i++) {
    const view = viewOf(true, `salt ${i}`);
    const [center] = view.hiddenCenters;
    expect(haversineKm(center, HOME)).toBeGreaterThan(0.09);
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
      // The positions are 32 bit numbers, which are about a meter off.
      expect(km < 0.002 || km > HIDDEN_KM - 0.002).toBe(true);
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
  const { hiddenCenters } = viewOf(true);
  const text = JSON.stringify(findRecords(timeline, hiddenCenters));
  expect(text).toContain(JSON.stringify(hiddenCenters[0]));
  for (const at of [HOME, CAFE]) expect(text).not.toContain(JSON.stringify(at));
});

it('hides the vehicle in the circle and never puts it at the real place', () => {
  const view = viewOf(true);
  const [center] = view.hiddenCenters;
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
  expect(findHiddenCenters(homes, 'a')).toHaveLength(1);
  expect(findHiddenCenters([...homes, { placeKey: 'work', at: MALL }], 'a')).toHaveLength(2);
});

import { beforeAll, describe, expect, it } from 'vitest';
import { EARTH_RADIUS_KM, angleBetween, normalize } from '@/domain/geo';
import { localDay } from '@/domain/time';
import { HOUR, T0, makeActivity, makeVisit } from '@/test-support';
import { buildTrack } from '@/timeline/build-legs';
import { buildView } from '@/view/build-view';
import { locate } from '@/view/locate';
import type { JourneyView } from '@/view/types';
import { followShot } from './follow-shot';

const FLIGHT = 12;
const SPEEDS = [1, 4, 16];
const day = localDay(T0, 0);
let view: JourneyView;

/** Trips in one city, a flight, a gap in the data, and trips in another city. */
beforeAll(() => {
  const home = { lat: 13.75, lng: 100.5 };
  const away = { lat: 35.7, lng: 139.7 };
  const activities = [];
  const visits = [];
  for (let i = 0; i < 25; i++) {
    const start = T0 + i * HOUR;
    const city = i <= FLIGHT ? home : i < 20 ? away : { lat: 43, lng: 141.3 };
    if (i % 2) visits.push(makeVisit({ start, at: city, placeKey: `${city.lat}` }));
    else if (i === FLIGHT)
      activities.push(
        makeActivity({ start, from: home, to: away, mode: 'flight', distanceMeters: 4_600_000 }),
      );
    else activities.push(makeActivity({ start, from: city, to: city }));
  }
  view = buildView(
    { visits, activities, pathBlocks: [] },
    buildTrack([]),
    { fromDay: day, toDay: day + 2 },
    [],
  );
});

function play(speed: number) {
  const step = speed / 60;
  const frames = Math.floor(view.schedule.seconds[view.items.length] / step);
  return Array.from({ length: frames }, (_, i) => ({
    seconds: i * step,
    ...followShot(view, i * step, speed)!,
  }));
}

describe('followShot', () => {
  it('zooms out as a flight starts and in as it ends, not earlier or later', () => {
    const frames = play(1);
    const widest = Math.max(...frames.map(({ spanKm }) => spanKm));
    const middle = Math.sqrt(widest * 20);
    const wide = frames.filter(
      ({ seconds, spanKm }) => spanKm > middle && seconds < view.schedule.seconds[FLIGHT + 3],
    );
    expect(view.schedule.seconds[FLIGHT] - wide[0].seconds).toBeCloseTo(0.35, 1);
    expect(wide.at(-1)!.seconds - view.schedule.seconds[FLIGHT + 1]).toBeCloseTo(0.35, 1);
  });

  it.each(SPEEDS)('changes the zoom gradually at %ix', (speed) => {
    const frames = play(speed);
    const zooms = frames.slice(1).map(({ spanKm }, i) => Math.log(spanKm / frames[i].spanKm));
    const changes = zooms.slice(1).map((zoom, i) => Math.abs(zoom - zooms[i]));
    expect(Math.max(...zooms.map(Math.abs))).toBeLessThan(0.15);
    expect(Math.max(...changes)).toBeLessThan(0.01);
  });

  it.each(SPEEDS)('keeps the playhead in view at %ix', (speed) => {
    for (const { seconds, center, spanKm } of play(speed)) {
      const position = normalize(locate(view, seconds)!.position);
      const offsetKm = angleBetween(position, center) * EARTH_RADIUS_KM;
      expect(offsetKm / spanKm).toBeLessThanOrEqual(0.3001);
    }
  });
});

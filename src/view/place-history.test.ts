import { expect, it } from 'vitest';
import { localDay } from '@/domain/time';
import { HOUR, makeActivity, makeVisit, T0 } from '@/test-support';
import { buildTrack } from '@/timeline/build-legs';
import { itemAt } from '@/timeline/build-schedule';
import { buildView } from './build-view';
import { placeHistory } from './place-history';

const day = localDay(T0, 0);
const timeline = {
  visits: [
    makeVisit({ placeKey: 'cafe' }),
    makeVisit({ placeKey: 'office', start: T0 + 2 * HOUR }),
    makeVisit({ placeKey: 'cafe', start: T0 + 4 * HOUR, utcOffsetMinutes: 420 }),
    makeVisit({ placeKey: 'cafe', start: T0 + 48 * HOUR }),
  ],
  activities: [makeActivity({ start: T0 + HOUR })],
  pathBlocks: [],
};
const view = buildView(timeline, buildTrack([]), { fromDay: day, toDay: day }, []);

it('lists the visits to one place in the date range, newest first', () => {
  expect(
    placeHistory(view, 'cafe').map(({ start, end, utcOffsetMinutes }) => [
      start,
      end,
      utcOffsetMinutes,
    ]),
  ).toEqual([
    [T0 + 4 * HOUR, T0 + 5 * HOUR, 420],
    [T0, T0 + HOUR, 0],
  ]);
  expect(placeHistory(view, 'unknown')).toEqual([]);
});

it('gives a playback position inside each visit', () => {
  for (const { itemIndex, seconds, start } of placeHistory(view, 'cafe')) {
    expect(itemAt(view.schedule, seconds)).toBe(itemIndex);
    expect(view.items[itemIndex].start).toBe(start);
  }
});

import 'fake-indexeddb/auto';
import { beforeEach, expect, it } from 'vitest';
import { localDay } from '@/domain/time';
import { computeStatistics } from '@/statistics/compute-statistics';
import { HOUR, makeActivity, makeBlock, makeVisit, T0 } from '@/test-support';
import { resolveTimeline } from '@/timeline/resolve-timeline';
import { JourneyDatabase } from './database';
import {
  deleteDataset,
  type ImportInput,
  loadTimeline,
  saveImport,
  setPlaceLabel,
} from './repository';

let db: JourneyDatabase;
let databaseCount = 0;
beforeEach(() => {
  db = new JourneyDatabase(`test-${databaseCount++}`);
});

const makeImport = (fileName: string, hours: number[]): ImportInput => ({
  fileName,
  source: 'android',
  importedAt: 1,
  skipped: 0,
  visits: hours.map((hour) => makeVisit({ start: T0 + hour * HOUR, placeKey: `p${hour}` })),
  activities: hours.map((hour) => makeActivity({ start: T0 + hour * HOUR })),
  pathBlocks: hours.map((hour) => makeBlock([[hour * 60, 13, 100]], { id: `p${hour}` })),
});

async function readTotals() {
  const { datasets, timeline } = await loadTimeline(db);
  const day = localDay(T0, 0);
  const { meters, visits } = computeStatistics(resolveTimeline(datasets, timeline), {
    fromDay: day - 9,
    toDay: day + 9,
  });
  return { datasets: datasets.length, meters, visits };
}

it('changes nothing when the same content is imported again', async () => {
  const first = await saveImport(db, makeImport('one.json', [1, 2, 3]));
  const before = await readTotals();
  const second = await saveImport(db, makeImport('renamed.json', [3, 2, 1]));
  expect(first).toMatchObject({ alreadyImported: false, added: 9 });
  expect(second).toMatchObject({ alreadyImported: true, added: 0 });
  expect(before).toEqual({ datasets: 1, meters: 3000, visits: 3 });
  expect(await readTotals()).toEqual(before);
});

it('stores the overlap of two files once', async () => {
  await saveImport(db, makeImport('one.json', [1, 2, 3]));
  expect(await saveImport(db, makeImport('two.json', [2, 3, 4]))).toMatchObject({ added: 3 });
  expect(await readTotals()).toEqual({ datasets: 2, meters: 4000, visits: 4 });
});

it('does not count a segment twice when Google revised it', async () => {
  await saveImport(db, makeImport('one.json', [1, 2]));
  const revised = makeImport('two.json', [2, 3]);
  revised.activities[0] = {
    ...revised.activities[0],
    id: 'revised',
    end: T0 + 2.9 * HOUR,
    distanceMeters: 1500,
  };
  await saveImport(db, revised);
  expect((await readTotals()).meters).toBe(1000 + 1500 + 1000);
});

it('keeps shared records when one of two overlapping datasets is deleted', async () => {
  const { dataset } = await saveImport(db, makeImport('one.json', [1, 2, 3]));
  const other = await saveImport(db, makeImport('two.json', [2, 3, 4]));
  await deleteDataset(db, dataset.id);
  expect(await readTotals()).toEqual({ datasets: 1, meters: 3000, visits: 3 });
  await deleteDataset(db, other.dataset.id);
  expect(await db.pathBlocks.count()).toBe(0);
  expect(await readTotals()).toEqual({ datasets: 0, meters: 0, visits: 0 });
});

it('keeps place labels after a dataset is deleted, and clears an empty label', async () => {
  const { dataset } = await saveImport(db, makeImport('one.json', [1]));
  await setPlaceLabel(db, 'p1', '  Noodle shop ');
  await deleteDataset(db, dataset.id);
  expect(await db.placeLabels.get('p1')).toEqual({ placeKey: 'p1', label: 'Noodle shop' });
  await setPlaceLabel(db, 'p1', ' ');
  expect(await db.placeLabels.count()).toBe(0);
});

it('restores typed arrays from storage', async () => {
  await saveImport(db, makeImport('one.json', [1]));
  const { timeline } = await loadTimeline(db);
  expect(timeline.pathBlocks[0].times).toBeInstanceOf(Float64Array);
  expect(timeline.pathBlocks[0].times[0]).toBe(T0 + HOUR);
});

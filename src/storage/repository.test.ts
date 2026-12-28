import 'fake-indexeddb/auto';
import { beforeEach, expect, it } from 'vitest';
import { localDay } from '@/domain/time';
import { computeStatistics } from '@/statistics/compute-statistics';
import { HOUR, makeActivity, makeBlock, makeVisit, T0 } from '@/test-support';
import { resolveTimeline } from '@/timeline/resolve-timeline';
import { JourneyDatabase } from './database';
import {
  chooseDays,
  deleteDataset,
  type ImportInput,
  loadTimeline,
  preferDataset,
  saveImport,
  setPlaceLabel,
  showDataset,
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

it('counts the file that the user prefers, also after a newer export of it', async () => {
  const other = (fileName: string, hours: number[]) => {
    const input = makeImport(fileName, hours);
    input.visits = input.visits.map((visit) => ({ ...visit, id: `x${visit.id}` }));
    input.activities = input.activities.map((activity) => ({
      ...activity,
      id: `x${activity.id}`,
      distanceMeters: 10,
    }));
    input.pathBlocks = input.pathBlocks.map((block) => ({ ...block, id: `x${block.id}` }));
    return input;
  };
  await saveImport(db, makeImport('mine.json', [1, 2, 3]));
  await saveImport(db, other('other.json', [1, 2, 3, 4]), { prefer: 'stored', remove: [] });
  expect((await readTotals()).meters).toBe(3010);
  await saveImport(db, other('other.json', [1, 2, 3, 4, 5]));
  expect((await readTotals()).meters).toBe(3020);
  await saveImport(db, other('again.json', [1, 2]), { prefer: 'new', remove: [] });
  expect((await readTotals()).meters).toBe(20 + 1000 + 20);
  const mine = (await db.datasets.toArray()).find(({ fileName }) => fileName === 'mine.json')!;
  await preferDataset(db, mine.id);
  expect((await readTotals()).meters).toBe(3020);
});

it('shows one file alone, without anything of the others', async () => {
  const small = await saveImport(db, makeImport('small.json', [2, 3]));
  const big = await saveImport(db, makeImport('big.json', [1, 2, 3, 4, 5]));
  const alone = { datasets: 2, meters: 2000, visits: 2 };
  const all = { datasets: 2, meters: 5000, visits: 5 };
  await showDataset(db, small.dataset.id);
  expect(await readTotals()).toEqual(alone);
  await showDataset(db, big.dataset.id);
  expect(await readTotals()).toEqual(all);
  await showDataset(db, small.dataset.id);
  expect(await readTotals()).toEqual(alone);

  const next = await saveImport(db, makeImport('next.json', [7]));
  expect(await readTotals()).toEqual({ datasets: 3, meters: 1000, visits: 1 });
  await deleteDataset(db, next.dataset.id);
  expect(await readTotals()).toEqual(all);
  await showDataset(db, small.dataset.id);
  await showDataset(db, null);
  expect(await readTotals()).toEqual(all);
});

it('deletes the files that a new one replaces', async () => {
  const { dataset } = await saveImport(db, makeImport('one.json', [1, 2, 3]));
  await saveImport(db, makeImport('two.json', [3, 4]), { prefer: 'new', remove: [dataset.id] });
  expect(await readTotals()).toEqual({ datasets: 1, meters: 2000, visits: 2 });
});

it('gives each chosen day to one file, and hands the days on to a newer export', async () => {
  const day = localDay(T0, 0);
  const daysOf = async () =>
    Object.fromEntries(
      (await db.datasets.toArray()).map(({ fileName, days = [] }) => [
        fileName,
        days.map(({ fromDay, toDay }) => [fromDay - day, toDay - day]),
      ]),
    );
  const one = await saveImport(db, makeImport('one.json', [1, 2, 30, 80]));
  const two = await saveImport(db, makeImport('two.json', [5, 6]));
  await chooseDays(db, { fromDay: day, toDay: day + 3 }, one.dataset.id);
  await chooseDays(db, { fromDay: day + 1, toDay: day + 1 }, two.dataset.id);
  expect(await daysOf()).toEqual({
    'one.json': [
      [0, 0],
      [2, 3],
    ],
    'two.json': [[1, 1]],
  });
  await chooseDays(db, { fromDay: day + 1, toDay: day + 1 }, null);
  await chooseDays(db, { fromDay: day + 1, toDay: day + 1 }, one.dataset.id);
  expect(await daysOf()).toEqual({ 'one.json': [[0, 3]], 'two.json': [] });
  // The newer export ends earlier, so the last days stay with the older one.
  await saveImport(db, makeImport('one-again.json', [1, 2, 30]));
  const [[, end]] = (await daysOf())['one-again.json'];
  expect(await daysOf()).toMatchObject({
    'one-again.json': [[0, end]],
    'one.json': [[end + 1, 3]],
  });
  // A new file that the user prefers takes all of its days.
  await saveImport(db, makeImport('three.json', [3, 90]), { prefer: 'new', remove: [] });
  expect(Object.values(await daysOf()).flat()).toEqual([]);
});

import type { EntityTable } from 'dexie';
import { clipRanges, joinRanges, subtractRange } from '@/domain/day-ranges';
import { localDay } from '@/domain/time';
import type {
  Activity,
  Dataset,
  DayRange,
  PathBlock,
  RecordBase,
  Timeline,
  Visit,
} from '@/domain/types';
import type { JourneyDatabase } from './database';

type Unsaved<T extends RecordBase> = Omit<T, 'datasetIds'>;

export type ImportInput = {
  fileName: string;
  source: Dataset['source'];
  importedAt: number;
  skipped: number;
  visits: Unsaved<Visit>[];
  activities: Unsaved<Activity>[];
  pathBlocks: Unsaved<PathBlock>[];
};

export type SaveResult = {
  dataset: Dataset;
  alreadyImported: boolean;
  /** Records that no earlier dataset had. */
  added: number;
  /** Records in the file. */
  total: number;
};

export type SaveOptions = {
  /** Which files count where the new one says something else than those before it. */
  prefer: 'new' | 'stored';
  /** Stored files to delete once the new one is in. */
  remove: string[];
};

async function hashIds(ids: string[]): Promise<string> {
  const bytes = new TextEncoder().encode(ids.sort().join('\n'));
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function uniqueById<T extends { id: string }>(records: T[]): T[] {
  return [...new Map(records.map((record) => [record.id, record])).values()];
}

/** Adds the dataset to existing rows and creates the rest. Returns how many rows are new. */
async function mergeRecords<T extends RecordBase>(
  table: EntityTable<T, 'id'>,
  records: Unsaved<T>[],
  datasetId: string,
  related: Set<string>,
): Promise<number> {
  const existing = await table.bulkGet(records.map((record) => record.id) as never);
  let added = 0;
  const rows = records.map((record, i) => {
    const row = existing[i];
    if (!row) added++;
    row?.datasetIds.forEach((id) => related.add(id));
    return { ...record, datasetIds: [...(row?.datasetIds ?? []), datasetId] } as T;
  });
  await table.bulkPut(rows as never);
  return added;
}

/** Without a choice, a newer export takes the place of the older one that it shares records with. */
function priorityFor(datasets: Dataset[], related: Set<string>, prefer?: SaveOptions['prefer']) {
  const priorities = datasets.map(({ priority = 0 }) => priority);
  if (prefer === 'new') return Math.max(0, ...priorities) + 1;
  if (prefer === 'stored') return Math.min(0, ...priorities) - 1;
  const own = priorities.filter((_, i) => related.has(datasets[i].id));
  return own.length > 0 ? Math.max(...own) : 0;
}

/** The same content gives the same id, whatever the file is called. */
export const datasetIdOf = ({ visits, activities, pathBlocks }: ImportInput): Promise<string> =>
  hashIds([...new Set([...visits, ...activities, ...pathBlocks].map(({ id }) => id))]);

const daysOf = (records: (Unsaved<Visit> | Unsaved<Activity>)[]): DayRange =>
  records.reduce<DayRange>(
    ({ fromDay, toDay }, { start, end, utcOffsetMinutes }) => ({
      fromDay: Math.min(fromDay, localDay(start, utcOffsetMinutes)),
      toDay: Math.max(toDay, localDay(end, utcOffsetMinutes)),
    }),
    { fromDay: Infinity, toDay: -Infinity },
  );

/** Drops these days from the choices of all files. */
async function freeDays(db: JourneyDatabase, range: DayRange): Promise<void> {
  for (const { id, days } of await db.datasets.toArray())
    if (days?.length) await db.datasets.update(id, { days: subtractRange(days, range) });
}

/** One transaction, so a crash or a cancelled worker leaves the database unchanged. */
export async function saveImport(
  db: JourneyDatabase,
  input: ImportInput,
  options?: SaveOptions,
): Promise<SaveResult> {
  const visits = uniqueById(input.visits);
  const activities = uniqueById(input.activities);
  const pathBlocks = uniqueById(input.pathBlocks);
  const all = [...visits, ...activities, ...pathBlocks];
  const id = await datasetIdOf(input);
  const dataset: Dataset = {
    id,
    fileName: input.fileName,
    source: input.source,
    importedAt: input.importedAt,
    start: all.reduce((min, record) => Math.min(min, record.start), Infinity),
    end: all.reduce((max, record) => Math.max(max, record.end), -Infinity),
    counts: {
      visits: visits.length,
      activities: activities.length,
      points: pathBlocks.reduce((sum, block) => sum + block.times.length, 0),
      skipped: input.skipped,
    },
  };

  const tables = [db.datasets, db.visits, db.activities, db.pathBlocks];
  return db.transaction('rw', tables, async () => {
    const known = await db.datasets.get(id);
    if (known) return { dataset: known, alreadyImported: true, added: 0, total: all.length };
    const datasets = await db.datasets.toArray();
    const related = new Set<string>();
    const added =
      (await mergeRecords(db.visits, visits, id, related)) +
      (await mergeRecords(db.activities, activities, id, related)) +
      (await mergeRecords(db.pathBlocks, pathBlocks, id, related));
    dataset.priority = priorityFor(datasets, related, options?.prefer);
    if (options?.prefer !== 'stored') {
      const range = daysOf([...visits, ...activities]);
      // A newer export also takes over the days that the user chose for the older one.
      const inherited = options?.prefer
        ? []
        : datasets.filter((other) => related.has(other.id)).flatMap(({ days = [] }) => days);
      if (options?.prefer) await freeDays(db, range);
      else for (const days of clipRanges(inherited, range)) await freeDays(db, days);
      dataset.days = joinRanges(clipRanges(inherited, range));
    }
    // The user sees one file at a time, and wants to see the one that just came in.
    if (options?.prefer !== 'stored' && datasets.some(({ isOnly }) => isOnly)) {
      await showDataset(db, null);
      dataset.isOnly = true;
    }
    await db.datasets.add(dataset);
    for (const other of options?.remove ?? []) await deleteDataset(db, other);
    return { dataset, alreadyImported: false, added, total: all.length };
  });
}

async function removeFromTable<T extends RecordBase>(
  table: EntityTable<T, 'id'>,
  datasetId: string,
): Promise<void> {
  const rows = await table.where('datasetIds').equals(datasetId).toArray();
  const orphans: string[] = [];
  const shared: T[] = [];
  for (const row of rows) {
    const datasetIds = row.datasetIds.filter((id) => id !== datasetId);
    if (datasetIds.length === 0) orphans.push(row.id);
    else shared.push({ ...row, datasetIds });
  }
  await table.bulkDelete(orphans as never);
  await table.bulkPut(shared as never);
}

/** Labels that the user typed stay, so importing the file again brings them back. */
export async function deleteDataset(db: JourneyDatabase, datasetId: string): Promise<void> {
  const tables = [db.datasets, db.visits, db.activities, db.pathBlocks];
  await db.transaction('rw', tables, async () => {
    await removeFromTable(db.visits, datasetId);
    await removeFromTable(db.activities, datasetId);
    await removeFromTable(db.pathBlocks, datasetId);
    await db.datasets.delete(datasetId);
  });
}

/** From now on this file counts where files differ. */
export async function preferDataset(db: JourneyDatabase, datasetId: string): Promise<void> {
  await db.transaction('rw', db.datasets, async () => {
    const datasets = await db.datasets.toArray();
    const priority = priorityFor(datasets, new Set(), 'new');
    await db.datasets.update(datasetId, { priority });
  });
}

/** Shows this file alone. Null shows all files together. */
export async function showDataset(db: JourneyDatabase, datasetId: string | null): Promise<void> {
  await db.datasets.toCollection().modify((dataset) => {
    dataset.isOnly = dataset.id === datasetId;
  });
}

/** On these days this file counts before all others. Null leaves them to the order of the files. */
export async function chooseDays(
  db: JourneyDatabase,
  range: DayRange,
  datasetId: string | null,
): Promise<void> {
  await db.transaction('rw', db.datasets, async () => {
    await freeDays(db, range);
    const dataset = datasetId === null ? undefined : await db.datasets.get(datasetId);
    if (dataset)
      await db.datasets.update(dataset.id, { days: joinRanges([...(dataset.days ?? []), range]) });
  });
}

export async function loadTimeline(
  db: JourneyDatabase,
): Promise<{ datasets: Dataset[]; timeline: Timeline }> {
  const tables = [db.datasets, db.visits, db.activities, db.pathBlocks];
  return db.transaction('r', tables, async () => {
    const [datasets, visits, activities, pathBlocks] = await Promise.all([
      db.datasets.toArray(),
      db.visits.toArray(),
      db.activities.toArray(),
      db.pathBlocks.toArray(),
    ]);
    return { datasets, timeline: { visits, activities, pathBlocks } };
  });
}

/** Without the path points, which take most of the space. */
export async function loadSegments(
  db: JourneyDatabase,
): Promise<{ datasets: Dataset[] } & Pick<Timeline, 'visits' | 'activities'>> {
  return db.transaction('r', [db.datasets, db.visits, db.activities], async () => {
    const [datasets, visits, activities] = await Promise.all([
      db.datasets.toArray(),
      db.visits.toArray(),
      db.activities.toArray(),
    ]);
    return { datasets, visits, activities };
  });
}

export async function setPlaceLabel(
  db: JourneyDatabase,
  placeKey: string,
  label: string,
): Promise<void> {
  const trimmed = label.trim();
  if (trimmed) await db.placeLabels.put({ placeKey, label: trimmed });
  else await db.placeLabels.delete(placeKey);
}

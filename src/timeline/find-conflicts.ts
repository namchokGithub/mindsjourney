import { localDay } from '@/domain/time';
import type { Activity, Dataset, DayRange, RecordBase, Visit } from '@/domain/types';
import { HOLE_MS, coverageOf, isMostlyCovered } from './coverage';

/** A stored file that says something else about the same time than a new one. */
export type Conflict = {
  dataset: Dataset;
  /** Visits and trips in the shared time that only one of the two files has. */
  differing: number;
  /** The days of these visits and trips. */
  range: DayRange;
};

/** Google changes a few records between two exports of the same Timeline. */
const MIN_SAME_SHARE = 0.8;
const MAX_EDGE_RECORDS = 2;

export type Unsaved<T extends RecordBase> = Omit<T, 'datasetIds'>;
export type Segments<V, A> = { visits: V[]; activities: A[] };

type Segment = Unsaved<Visit> | Unsaved<Activity>;

const topLevelOf = <V extends { level: number }, A>({ visits, activities }: Segments<V, A>) => [
  ...visits.filter((visit) => visit.level === 0),
  ...activities,
];

/** The records of one file in the time of the other one. */
function compare(records: Segment[], others: Segment[]) {
  const covered = coverageOf(others, HOLE_MS);
  const known = new Set(others.map(({ id }) => id));
  const inside = records.filter((record) => isMostlyCovered(covered, record));
  const differing = inside.filter(({ id }) => !known.has(id));
  const isSame =
    differing.length <= MAX_EDGE_RECORDS || 1 - differing.length / inside.length >= MIN_SAME_SHARE;
  return { differing, isSame };
}

/**
 * The visits and trips of both sides that say something else about the shared time. Empty when the
 * new file is another export of the same Timeline.
 */
export function differencesTo(
  incoming: Segments<Unsaved<Visit>, Unsaved<Activity>>,
  { id }: Dataset,
  stored: Segments<Visit, Activity>,
): Segment[] {
  const added = topLevelOf(incoming);
  const own = topLevelOf(stored).filter(({ datasetIds }) => datasetIds.includes(id));
  const sides = [compare(added, own), compare(own, added)];
  return sides.every(({ isSame }) => isSame) ? [] : sides.flatMap(({ differing }) => differing);
}

const daysOf = (records: Segment[]): DayRange =>
  records.reduce<DayRange>(
    ({ fromDay, toDay }, { start, end, utcOffsetMinutes }) => ({
      fromDay: Math.min(fromDay, localDay(start, utcOffsetMinutes)),
      toDay: Math.max(toDay, localDay(end, utcOffsetMinutes)),
    }),
    { fromDay: Infinity, toDay: -Infinity },
  );

/** Finds the stored files to ask about. A newer export of the same Timeline is not a conflict. */
export function findConflicts(
  incoming: Segments<Unsaved<Visit>, Unsaved<Activity>>,
  datasets: Dataset[],
  stored: Segments<Visit, Activity>,
): Conflict[] {
  return datasets.flatMap((dataset) => {
    const records = differencesTo(incoming, dataset, stored);
    return records.length > 0 ? { dataset, differing: records.length, range: daysOf(records) } : [];
  });
}

/** Two stored files that say something else about the same time. */
export type Overlap = Omit<Conflict, 'dataset'> & { ids: [string, string] };

export function findOverlaps(datasets: Dataset[], stored: Segments<Visit, Activity>): Overlap[] {
  return datasets.flatMap(({ id }, i) => {
    const isOwn = ({ datasetIds }: RecordBase) => datasetIds.includes(id);
    const own = {
      visits: stored.visits.filter(isOwn),
      activities: stored.activities.filter(isOwn),
    };
    return findConflicts(own, datasets.slice(i + 1), stored).map(
      ({ dataset, ...rest }): Overlap => ({ ids: [id, dataset.id], ...rest }),
    );
  });
}

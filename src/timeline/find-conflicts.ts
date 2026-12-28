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

type Unsaved<T extends RecordBase> = Omit<T, 'datasetIds'>;
type Segments<V, A> = { visits: V[]; activities: A[] };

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

/** The pairs of stored files that say something else about the same time. */
export function findOverlaps(
  datasets: Dataset[],
  stored: Segments<Visit, Activity>,
): [string, string][] {
  return datasets.flatMap(({ id }, i) => {
    const isOwn = ({ datasetIds }: RecordBase) => datasetIds.includes(id);
    const own = {
      visits: stored.visits.filter(isOwn),
      activities: stored.activities.filter(isOwn),
    };
    return findConflicts(own, datasets.slice(i + 1), stored).map(
      ({ dataset }): [string, string] => [id, dataset.id],
    );
  });
}

/** Finds the stored files to ask about. A newer export of the same Timeline is not a conflict. */
export function findConflicts(
  incoming: Segments<Unsaved<Visit>, Unsaved<Activity>>,
  datasets: Dataset[],
  stored: Segments<Visit, Activity>,
): Conflict[] {
  const added = topLevelOf(incoming);
  const rows = topLevelOf(stored);
  return datasets.flatMap((dataset) => {
    const own = rows.filter(({ datasetIds }) => datasetIds.includes(dataset.id));
    const sides = [compare(added, own), compare(own, added)];
    if (sides.every(({ isSame }) => isSame)) return [];
    const differing = sides.flatMap((side) => side.differing);
    return {
      dataset,
      differing: differing.length,
      range: differing.reduce<DayRange>(
        ({ fromDay, toDay }, { start, end, utcOffsetMinutes }) => ({
          fromDay: Math.min(fromDay, localDay(start, utcOffsetMinutes)),
          toDay: Math.max(toDay, localDay(end, utcOffsetMinutes)),
        }),
        { fromDay: Infinity, toDay: -Infinity },
      ),
    };
  });
}

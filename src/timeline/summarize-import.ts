import type { Activity, Dataset, RecordBase, Visit } from '@/domain/types';
import { type Segments, type Unsaved, differencesTo } from './find-conflicts';

/** What a file brings, measured against the files before it. Each trip counts in one place only. */
export type ImportSummary = {
  newTrips: number;
  /** Trips that an earlier export of the same Timeline has with other times or ends. */
  updatedTrips: number;
  /** Visits and trips that were already stored. */
  duplicates: number;
  newPlaces: number;
  /** Visits and trips of both sides that say something else about the same time. */
  conflicts: number;
};

type Span = Pick<RecordBase, 'start' | 'end'>;

/** True when the two spans share more than half of the shorter one. */
const isSameTime = (a: Span, b: Span) =>
  Math.min(a.end, b.end) - Math.max(a.start, b.start) >
  Math.min(a.end - a.start, b.end - b.start) / 2;

export function summarizeImport(
  incoming: Segments<Unsaved<Visit>, Unsaved<Activity>>,
  datasets: Dataset[],
  stored: Segments<Visit, Activity>,
  removed: string[] = [],
): ImportSummary {
  const kept = datasets.filter(({ id }) => !removed.includes(id));
  const conflicting = new Set(
    kept.flatMap((dataset) => differencesTo(incoming, dataset, stored).map(({ id }) => id)),
  );
  const known = new Set([...stored.visits, ...stored.activities].map(({ id }) => id));
  const own = new Set(incoming.activities.map(({ id }) => id));
  const isKept = ({ datasetIds }: RecordBase) => datasetIds.some((id) => !removed.includes(id));
  const replaced = stored.activities.filter(
    (trip) => !own.has(trip.id) && !conflicting.has(trip.id) && isKept(trip),
  );
  const trips = incoming.activities.filter(({ id }) => !known.has(id) && !conflicting.has(id));
  const updatedTrips = trips.filter((trip) => replaced.some((old) => isSameTime(old, trip))).length;

  const knownPlaces = new Set(stored.visits.map(({ placeKey }) => placeKey));
  const newPlaces = new Set(
    incoming.visits
      .filter(({ id, placeKey }) => !conflicting.has(id) && !knownPlaces.has(placeKey))
      .map(({ placeKey }) => placeKey),
  );
  return {
    newTrips: trips.length - updatedTrips,
    updatedTrips,
    duplicates: [...incoming.visits, ...incoming.activities].filter(({ id }) => known.has(id))
      .length,
    newPlaces: newPlaces.size,
    conflicts: conflicting.size,
  };
}

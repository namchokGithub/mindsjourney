import type { Dataset, PathBlock, RecordBase, Timeline } from '@/domain/types';
import {
  type Coverage,
  HOLE_MS,
  coverageOf,
  isCovered,
  isMostlyCovered,
  joinCoverages,
} from './coverage';

const byStart = (a: RecordBase, b: RecordBase) => a.start - b.start || a.end - b.end;

/** The file that counts most comes first. */
export function rankDatasets(datasets: Dataset[]): Dataset[] {
  return [...datasets].sort(
    (a, b) => (b.priority ?? 0) - (a.priority ?? 0) || b.end - a.end || b.importedAt - a.importedAt,
  );
}

/** Leaves only the points outside the covered time. */
function clipBlock(block: PathBlock, covered: Coverage): PathBlock | null {
  const free = Array.from(block.times.keys()).filter((i) => !isCovered(covered, block.times[i]));
  if (free.length === block.times.length) return block;
  if (free.length === 0) return null;
  const times = Float64Array.from(free, (i) => block.times[i]);
  return {
    ...block,
    start: times[0],
    end: times[times.length - 1],
    times,
    lats: Float64Array.from(free, (i) => block.lats[i]),
    lngs: Float64Array.from(free, (i) => block.lngs[i]),
  };
}

/**
 * Merges the files so that each moment comes from one of them, the one that ranks first. The other
 * files only fill the time that it lacks. A record that crosses the edge stays when at least half
 * of it is outside.
 *
 * Two exports of the same Timeline have records in common. There an older export may also fill
 * small holes, and path points or nested visits that the newer one lost. Files without a common
 * record can be from two people or two phones, so nothing of them may mix.
 */
export function resolveTimeline(datasets: Dataset[], timeline: Timeline): Timeline {
  const { activities, pathBlocks } = timeline;
  const ranked = rankDatasets(datasets);
  const rankOf = new Map(ranked.map(({ id }, rank) => [id, rank]));
  const ranksOf = (record: RecordBase) => record.datasetIds.map((id) => rankOf.get(id) ?? Infinity);
  const topLevel = timeline.visits.filter((visit) => visit.level === 0);
  const nested = timeline.visits.filter((visit) => visit.level > 0);
  if (ranked.length < 2) {
    return {
      visits: [...timeline.visits].sort(byStart),
      activities: [...activities].sort(byStart),
      pathBlocks: [...pathBlocks].sort(byStart),
    };
  }

  const related = new Set<string>();
  for (const record of [...topLevel, ...activities]) {
    if (record.datasetIds.length < 2) continue;
    const ranks = ranksOf(record);
    for (const a of ranks) for (const b of ranks) related.add(`${a} ${b}`);
  }

  const files = ranked.map(({ id }) => {
    const own = <T extends RecordBase>(records: T[]) =>
      records.filter(({ datasetIds }) => datasetIds.includes(id));
    const segments = [...own(topLevel), ...own(activities)];
    return {
      segments: coverageOf(segments),
      nested: coverageOf(own(nested)),
      paths: coverageOf(own(pathBlocks)),
      whole: coverageOf(segments, HOLE_MS),
    };
  });
  /** What the files before this one cover, for each kind of record. */
  const taken = files.map((_, rank) => {
    const before = files.slice(0, rank);
    const isRelated = before.map((_, other) => related.has(`${rank} ${other}`));
    const join = (kind: 'segments' | 'nested' | 'paths') =>
      joinCoverages(
        before.flatMap((file, i) => (isRelated[i] ? [file[kind]] : [file.whole, file[kind]])),
      );
    return { segments: join('segments'), nested: join('nested'), paths: join('paths') };
  });

  const takenFor = (record: RecordBase) => taken[Math.min(...ranksOf(record))];
  const isFree = (kind: 'segments' | 'nested') => (record: RecordBase) => {
    const before = takenFor(record);
    return !before || !isMostlyCovered(before[kind], record);
  };
  return {
    visits: [...topLevel.filter(isFree('segments')), ...nested.filter(isFree('nested'))].sort(
      byStart,
    ),
    activities: activities.filter(isFree('segments')).sort(byStart),
    pathBlocks: pathBlocks
      .flatMap((block) => {
        const before = takenFor(block);
        return (before ? clipBlock(block, before.paths) : block) ?? [];
      })
      .sort(byStart),
  };
}

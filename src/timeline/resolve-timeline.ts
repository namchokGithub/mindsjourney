import { DAY_MS, MINUTE_MS, inRange } from '@/domain/time';
import type {
  Activity,
  Dataset,
  DayRange,
  PathBlock,
  RecordBase,
  Timeline,
  Visit,
} from '@/domain/types';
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

/** Cuts the visit at the local midnights where chosen days begin or end. */
function splitVisit(visit: Visit, chosen: DayRange[]): Visit[] {
  const cuts = chosen
    .flatMap(({ fromDay, toDay }) => [fromDay, toDay + 1])
    .map((day) => day * DAY_MS - visit.utcOffsetMinutes * MINUTE_MS)
    .filter((time) => time > visit.start && time < visit.end);
  if (cuts.length === 0) return [visit];
  const edges = [visit.start, ...new Set(cuts.sort((a, b) => a - b)), visit.end];
  return edges.slice(1).map((end, i) => ({ ...visit, start: edges[i], end }));
}

/** Undoes the cuts between parts that both stayed. A part after a gap becomes a visit of its own. */
function rejoinVisits(parts: Visit[]): Visit[] {
  const visits: Visit[] = [];
  const last = new Map<string, Visit>();
  for (const part of parts.sort(byStart)) {
    const before = last.get(part.id);
    if (before?.end === part.start) {
      before.end = part.end;
      continue;
    }
    const visit = { ...part, id: before ? `${part.id}|${part.start}` : part.id };
    last.set(part.id, visit);
    visits.push(visit);
  }
  return visits;
}

type Segment = Visit | Activity;

const isOn = (days: DayRange[], { start, end, utcOffsetMinutes }: Segment) =>
  days.some((range) => inRange(range, (start + end) / 2, utcOffsetMinutes));

/**
 * Merges the files so that each moment comes from one of them, the one that ranks first. The other
 * files only fill the time that it lacks. A record that crosses the edge stays when at least half
 * of it is outside. On days that the user chose for a file, that file goes before all others.
 *
 * Two exports of the same Timeline have records in common. There an older export may also fill
 * small holes, and path points or nested visits that the newer one lost. Files without a common
 * record can be from two people or two phones, so nothing of them may mix.
 *
 * When the user looks at one file alone, nothing of the others counts.
 */
export function resolveTimeline(datasets: Dataset[], timeline: Timeline): Timeline {
  const only = datasets.find(({ isOnly }) => isOnly);
  if (only && datasets.length > 1) {
    const own = <T extends RecordBase>(records: T[]) =>
      records.filter(({ datasetIds }) => datasetIds.includes(only.id));
    return resolveTimeline([only], {
      visits: own(timeline.visits),
      activities: own(timeline.activities),
      pathBlocks: own(timeline.pathBlocks),
    });
  }
  const { activities, pathBlocks } = timeline;
  const ranked = rankDatasets(datasets);
  if (ranked.length < 2) {
    return {
      visits: [...timeline.visits].sort(byStart),
      activities: [...activities].sort(byStart),
      pathBlocks: [...pathBlocks].sort(byStart),
    };
  }
  const chosen = ranked.flatMap(({ days = [] }) => days);
  const visits =
    chosen.length > 0
      ? timeline.visits.flatMap((visit) => splitVisit(visit, chosen))
      : timeline.visits;
  const topLevel = visits.filter((visit) => visit.level === 0);
  const nested = visits.filter((visit) => visit.level > 0);

  const related = new Set<string>();
  for (const { datasetIds } of [...topLevel, ...activities]) {
    if (datasetIds.length < 2) continue;
    for (const a of datasetIds) for (const b of datasetIds) related.add(`${a} ${b}`);
  }

  /** The records of a file, or only those on the days that the user chose for it. */
  const makeLayer = (id: string, days?: DayRange[]) => {
    const own = <T extends RecordBase>(records: T[]) =>
      records.filter(({ datasetIds }) => datasetIds.includes(id));
    const ownSegments = <T extends Segment>(records: T[]) =>
      days ? own(records).filter((record) => isOn(days, record)) : own(records);
    const segments = [...ownSegments(topLevel), ...ownSegments(activities)];
    const whole = coverageOf(segments, HOLE_MS);
    // A path has no time zone, so it follows the visits and trips around it.
    const holdsPath = (block: PathBlock) => !days || isMostlyCovered(whole, block);
    return {
      id,
      holdsSegment: (record: Segment) => !days || isOn(days, record),
      holdsPath,
      segments: coverageOf(segments),
      nested: coverageOf(ownSegments(nested)),
      paths: coverageOf(own(pathBlocks).filter(holdsPath)),
      whole,
    };
  };
  const layers = [
    ...ranked.flatMap(({ id, days }) => (days?.length ? makeLayer(id, days) : [])),
    ...ranked.map(({ id }) => makeLayer(id)),
  ];
  /** What the layers before this one cover, for each kind of record. */
  const taken = layers.map(({ id }, rank) => {
    const before = layers.slice(0, rank);
    const join = (kind: 'segments' | 'nested' | 'paths') =>
      joinCoverages(
        before.flatMap((layer) =>
          layer.id === id || related.has(`${id} ${layer.id}`)
            ? [layer[kind]]
            : [layer.whole, layer[kind]],
        ),
      );
    return { segments: join('segments'), nested: join('nested'), paths: join('paths') };
  });

  const isFree =
    (kind: 'segments' | 'nested') =>
    (record: Segment): boolean => {
      const rank = layers.findIndex(
        (layer) => record.datasetIds.includes(layer.id) && layer.holdsSegment(record),
      );
      return rank < 0 || !isMostlyCovered(taken[rank][kind], record);
    };
  const kept = [...topLevel.filter(isFree('segments')), ...nested.filter(isFree('nested'))];
  return {
    visits: chosen.length > 0 ? rejoinVisits(kept) : kept.sort(byStart),
    activities: activities.filter(isFree('segments')).sort(byStart),
    pathBlocks: pathBlocks
      .flatMap((block) => {
        const rank = layers.findIndex(
          (layer) => block.datasetIds.includes(layer.id) && layer.holdsPath(block),
        );
        return (rank < 0 ? block : clipBlock(block, taken[rank].paths)) ?? [];
      })
      .sort(byStart),
  };
}

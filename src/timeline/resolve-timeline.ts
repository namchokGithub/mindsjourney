import { lowerBound } from '@/domain/search';
import type { Dataset, RecordBase, Timeline } from '@/domain/types';

/** True when the records share more than half of the shorter one. */
function isSameMoment(a: RecordBase, b: RecordBase): boolean {
  const overlap = Math.min(a.end, b.end) - Math.max(a.start, b.start);
  const shorter = Math.min(a.end - a.start, b.end - b.start);
  return shorter === 0 ? overlap >= 0 : overlap > shorter / 2;
}

const byStart = (a: RecordBase, b: RecordBase) => a.start - b.start || a.end - b.end;

function resolveKind<T extends RecordBase>(records: T[], rankOf: Map<string, number>): T[] {
  const groups = new Map<number, T[]>();
  for (const record of records) {
    const rank = Math.min(...record.datasetIds.map((id) => rankOf.get(id) ?? Infinity));
    const group = groups.get(rank);
    if (group) group.push(record);
    else groups.set(rank, [record]);
  }

  let accepted: T[] = [];
  for (const rank of [...groups.keys()].sort((a, b) => a - b)) {
    const group = groups.get(rank)!;
    const starts = accepted.map((record) => record.start);
    const longest = accepted.reduce((max, record) => Math.max(max, record.end - record.start), 0);
    const kept = group.filter((record) => {
      for (let i = lowerBound(starts, record.start - longest); i < accepted.length; i++) {
        if (accepted[i].start > record.end) return true;
        if (isSameMoment(accepted[i], record)) return false;
      }
      return true;
    });
    accepted = accepted.concat(kept).sort(byStart);
  }
  return accepted;
}

/**
 * Merges overlapping exports. Google can revise a segment between two exports, so the export
 * that reaches furthest in time wins and older versions of the same moment are dropped.
 */
export function resolveTimeline(datasets: Dataset[], timeline: Timeline): Timeline {
  const ranked = [...datasets].sort((a, b) => b.end - a.end || b.importedAt - a.importedAt);
  const rankOf = new Map(ranked.map((dataset, index) => [dataset.id, index]));
  const topLevel = timeline.visits.filter((visit) => visit.level === 0);
  const nested = timeline.visits.filter((visit) => visit.level > 0);
  return {
    visits: [...resolveKind(topLevel, rankOf), ...resolveKind(nested, rankOf)].sort(byStart),
    activities: resolveKind(timeline.activities, rankOf),
    pathBlocks: resolveKind(timeline.pathBlocks, rankOf),
  };
}

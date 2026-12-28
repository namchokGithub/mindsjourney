import { upperBound } from '@/domain/search';
import { HOUR_MS } from '@/domain/time';
import type { EpochMs } from '@/domain/types';

type Span = { start: EpochMs; end: EpochMs };

/** Separate stretches of time in order. Stretch `i` goes from `starts[i]` to `ends[i]`. */
export type Coverage = { starts: number[]; ends: number[] };

/** Within one file, a shorter hole between two records still belongs to that file. */
export const HOLE_MS = 6 * HOUR_MS;

export function coverageOf(spans: Span[], maxHole = 0): Coverage {
  const starts: number[] = [];
  const ends: number[] = [];
  for (const { start, end } of [...spans].sort((a, b) => a.start - b.start)) {
    const last = ends.length - 1;
    if (last >= 0 && start - ends[last] <= maxHole) ends[last] = Math.max(ends[last], end);
    else {
      starts.push(start);
      ends.push(end);
    }
  }
  return { starts, ends };
}

export const joinCoverages = (coverages: Coverage[]): Coverage =>
  coverageOf(
    coverages.flatMap(({ starts, ends }) => starts.map((start, i) => ({ start, end: ends[i] }))),
  );

export function isCovered({ starts, ends }: Coverage, time: EpochMs): boolean {
  const i = upperBound(starts, time) - 1;
  return i >= 0 && time <= ends[i];
}

/** True when more than half of the span is covered. */
export function isMostlyCovered(coverage: Coverage, { start, end }: Span): boolean {
  if (start === end) return isCovered(coverage, start);
  const { starts, ends } = coverage;
  let covered = 0;
  for (let i = Math.max(0, upperBound(starts, start) - 1); i < starts.length; i++) {
    if (starts[i] >= end) break;
    covered += Math.max(0, Math.min(end, ends[i]) - Math.max(start, starts[i]));
  }
  return covered > (end - start) / 2;
}

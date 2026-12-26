import { upperBound } from '@/domain/search';
import type { EpochMs } from '@/domain/types';

const VISIT_SECONDS = 0.3;

export type ScheduleInput = {
  kind: 'leg' | 'visit';
  start: EpochMs;
  end: EpochMs;
  /** Ignored for visits. */
  distanceMeters: number;
};

/** Item `i` plays from `seconds[i]` to `seconds[i + 1]` and covers `starts[i]` to `ends[i]`. */
export type Schedule = {
  seconds: Float64Array;
  starts: Float64Array;
  ends: Float64Array;
};

function secondsFor(item: ScheduleInput): number {
  if (item.kind === 'visit') return VISIT_SECONDS;
  const seconds = 0.6 + 0.5 * Math.log(1 + item.distanceMeters / 1000);
  return Math.min(4, Math.max(0.6, seconds));
}

/** Items must be sorted by start. Overlaps are trimmed so that time never runs backwards. */
export function buildSchedule(items: ScheduleInput[]): Schedule {
  const seconds = new Float64Array(items.length + 1);
  const starts = new Float64Array(items.length);
  const ends = new Float64Array(items.length);
  let previousEnd = -Infinity;
  items.forEach((item, i) => {
    seconds[i + 1] = seconds[i] + secondsFor(item);
    starts[i] = Math.max(item.start, previousEnd);
    ends[i] = Math.max(item.end, starts[i]);
    previousEnd = ends[i];
  });
  return { seconds, starts, ends };
}

export function durationOf(schedule: Schedule): number {
  return schedule.seconds[schedule.seconds.length - 1];
}

/** Index of the item that plays at `playhead`, or -1 for an empty schedule. */
export function itemAt(schedule: Schedule, playhead: number): number {
  const count = schedule.starts.length;
  if (count === 0) return -1;
  return Math.min(count - 1, Math.max(0, upperBound(schedule.seconds, playhead) - 1));
}

export function toTimelineTime(schedule: Schedule, playhead: number): EpochMs {
  const i = itemAt(schedule, playhead);
  if (i < 0) return NaN;
  const { seconds, starts, ends } = schedule;
  const progress = (playhead - seconds[i]) / (seconds[i + 1] - seconds[i]);
  return starts[i] + (ends[i] - starts[i]) * Math.min(1, Math.max(0, progress));
}

/** A time between two items maps to the start of the later one. */
export function toPlayhead(schedule: Schedule, time: EpochMs): number {
  const { seconds, starts, ends } = schedule;
  if (starts.length === 0) return 0;
  const i = upperBound(starts, time) - 1;
  if (i < 0) return 0;
  if (time > ends[i]) return seconds[i + 1];
  const span = ends[i] - starts[i];
  const progress = span === 0 ? 0 : (time - starts[i]) / span;
  return seconds[i] + (seconds[i + 1] - seconds[i]) * progress;
}

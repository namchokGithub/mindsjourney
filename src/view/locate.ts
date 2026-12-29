import type { Vec3 } from '@/domain/geo';
import { GLOBE_RADIUS } from '@/domain/geo';
import { upperBound } from '@/domain/search';
import { itemAt, toTimelineTime } from '@/timeline/build-schedule';
import type { JourneyView, SegmentSet } from './types';

export type Located = {
  time: number;
  itemIndex: number;
  position: Vec3;
  /** The segment that the playhead is on, or null during a visit. */
  active: { set: SegmentSet; index: number } | null;
  /** In a hidden circle. The position is then its middle or the point where the route enters it. */
  isHidden: boolean;
};

/** Index of the segment that covers `time`, or -1. */
function segmentAt(set: SegmentSet, time: number): number {
  const index = upperBound(set.starts, time) - 1;
  return index >= 0 && time <= set.ends[index] ? index : -1;
}

/** Where the drawn route of a leg stops before `time`, or where it starts after it. */
function edgeOf(view: JourneyView, itemIndex: number, time: number): Vec3 | null {
  let edge: Vec3 | null = null;
  let nearest = Infinity;
  for (const { starts, ends, items, positions } of [view.recorded, view.estimated]) {
    const next = upperBound(starts, time);
    for (const [i, at, away] of [
      [next - 1, 3, time - ends[next - 1]],
      [next, 0, starts[next] - time],
    ]) {
      if (items[i] !== itemIndex || away >= nearest) continue;
      nearest = away;
      edge = [positions[i * 6 + at], positions[i * 6 + at + 1], positions[i * 6 + at + 2]];
    }
  }
  return edge;
}

export function locate(view: JourneyView, playhead: number): Located | null {
  const itemIndex = itemAt(view.schedule, playhead);
  if (itemIndex < 0) return null;
  const time = toTimelineTime(view.schedule, playhead);
  const item = view.items[itemIndex];
  if (item.kind === 'leg') {
    for (const set of [view.recorded, view.estimated]) {
      const index = segmentAt(set, time);
      if (index < 0) continue;
      const span = set.ends[index] - set.starts[index];
      const f = span > 0 ? (time - set.starts[index]) / span : 1;
      const at = (axis: number) => {
        const from = set.positions[index * 6 + axis];
        return from + (set.positions[index * 6 + 3 + axis] - from) * f;
      };
      return {
        time,
        itemIndex,
        position: [at(0), at(1), at(2)],
        active: { set, index },
        isHidden: false,
      };
    }
  }
  const isHidden = item.kind === 'visit' ? item.isHidden === true : view.isHiding;
  const edge = item.kind === 'leg' && isHidden ? edgeOf(view, itemIndex, time) : null;
  if (edge) return { time, itemIndex, position: edge, active: null, isHidden };
  const [x, y, z] = item.cap.center;
  return {
    time,
    itemIndex,
    position: [x * GLOBE_RADIUS, y * GLOBE_RADIUS, z * GLOBE_RADIUS],
    active: null,
    isHidden,
  };
}

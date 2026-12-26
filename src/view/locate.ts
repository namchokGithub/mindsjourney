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
};

/** Index of the segment that covers `time`, or -1. */
function segmentAt(set: SegmentSet, time: number): number {
  const index = upperBound(set.starts, time) - 1;
  return index >= 0 && time <= set.ends[index] ? index : -1;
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
      return { time, itemIndex, position: [at(0), at(1), at(2)], active: { set, index } };
    }
  }
  const [x, y, z] = item.cap.center;
  return {
    time,
    itemIndex,
    position: [x * GLOBE_RADIUS, y * GLOBE_RADIUS, z * GLOBE_RADIUS],
    active: null,
  };
}

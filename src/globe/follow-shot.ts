import {
  type Cap,
  type Vec3,
  EARTH_RADIUS_KM,
  angleBetween,
  mergeCaps,
  normalize,
  slerp,
} from '@/domain/geo';
import { itemAt } from '@/timeline/build-schedule';
import { locate } from '@/view/locate';
import type { JourneyView } from '@/view/types';
import { type Shot, shotOf, shotToward } from './camera-model';

/** The view stays wide for this long before a long trip starts and after it ends. */
const HOLD_SECONDS = 0.35;
/** A zoom takes twice this long. All times here are real seconds, at every playback speed. */
const BLEND_SECONDS = 0.9;
/** The playhead stays this close to the center, as a share of the visible width. */
const MAX_OFFSET = 0.3;
/** How far a cut looks ahead, because the camera then stands still for a whole item. */
const CUT_AHEAD_SECONDS = 1.6;

/** Share of a smooth hill between -1 and 1 that lies before `x`. */
function shareBefore(x: number): number {
  const t = Math.min(1, Math.max(-1, x));
  return (1 + t + Math.sin(Math.PI * t) / Math.PI) / 2;
}

/** An area that the camera must show from one playhead position to another. */
type Part = { cap: Cap; from: number; to: number };

function partsBetween({ items, schedule }: JourneyView, from: number, to: number, hold: number) {
  const parts: Part[] = [];
  const last = itemAt(schedule, to + hold);
  for (let i = itemAt(schedule, from - hold); i <= last; i++) {
    const end = schedule.seconds[i + 1];
    parts.push({ cap: items[i].cap, from: schedule.seconds[i] - hold, to: end + hold });
    // Both sides of a gap in the data have to fit while the playhead jumps across it.
    if (i < last)
      parts.push({
        cap: mergeCaps(items[i].cap, items[i + 1].cap),
        from: end - hold,
        to: end + hold,
      });
  }
  return parts;
}

/**
 * What the camera shows at `playhead`. It is the average of the wide and narrow views just before
 * and just after it, so a zoom is centered on the moment when a trip starts or ends.
 */
export function followShot(view: JourneyView, playhead: number, speed: number): Shot | null {
  const at = locate(view, playhead);
  if (!at) return null;
  const blend = BLEND_SECONDS * speed;
  const [from, to] = [playhead - blend, playhead + blend];
  const parts = partsBetween(view, from, to, HOLD_SECONDS * speed);
  const edges = parts
    .flatMap((part) => [part.from, part.to])
    .filter((edge) => edge > from && edge < to)
    .concat(from, to)
    .sort((a, b) => a - b);

  let logSpan = 0;
  const center: Vec3 = [0, 0, 0];
  const end = view.schedule.seconds[view.items.length];
  for (let i = 1; i < edges.length; i++) {
    const middle = Math.min(end, Math.max(0, (edges[i - 1] + edges[i]) / 2));
    const { cap } = parts
      .filter((part) => part.from <= middle && middle <= part.to)
      .reduce((widest, part) => (part.cap.radius > widest.cap.radius ? part : widest));
    const shot = shotOf(cap);
    const weight =
      shareBefore((edges[i] - playhead) / blend) - shareBefore((edges[i - 1] - playhead) / blend);
    logSpan += Math.log(shot.spanKm) * weight;
    shot.center.forEach((value, axis) => (center[axis] += value * weight));
  }

  const spanKm = Math.exp(logSpan);
  const position = normalize(at.position);
  const aim = slerp(normalize(center), position, 0.35);
  const offset = angleBetween(position, aim);
  const limit = (spanKm * MAX_OFFSET) / EARTH_RADIUS_KM;
  return { center: offset > limit ? slerp(position, aim, limit / offset) : aim, spanKm };
}

/** For reduced motion: one still view that fits the current item and what comes next. */
export function cutShot(view: JourneyView, playhead: number, speed: number): Shot | null {
  const at = locate(view, playhead);
  if (!at) return null;
  const until = playhead + CUT_AHEAD_SECONDS * speed;
  let cap = view.items[at.itemIndex].cap;
  for (let i = at.itemIndex + 1; i < view.items.length; i++) {
    if (i > at.itemIndex + 1 && view.schedule.seconds[i] > until) break;
    cap = mergeCaps(cap, view.items[i].cap);
  }
  return shotToward(cap, at.position);
}

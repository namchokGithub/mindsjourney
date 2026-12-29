import type { TransportMode } from '@/domain/types';
import { type Vec3, normalize } from '@/domain/geo';
import { locate } from './locate';
import type { JourneyView } from './types';

/** Short enough to follow a bend, long enough to ignore a jump of the GPS. */
const WINDOW_SECONDS = 0.15;
/** About 10 cm. Anything less has no direction. */
const MIN_MOVE = 1.5e-6;

export type VehicleState = {
  mode: TransportMode;
  /** Points up from the globe and has its height. */
  position: Vec3;
  /** Unit vector along the route, or null for a leg that stays in one place. */
  heading: Vec3 | null;
  /** It is near home or work, and the map must not show it. */
  isHidden: boolean;
};

/** What travels at `playhead`. During a visit the vehicle of the leg before it waits there. */
export function vehicleAt(view: JourneyView, playhead: number): VehicleState | null {
  const at = locate(view, playhead);
  if (!at) return null;
  const isLeg = (i: number) => view.items[i]?.kind === 'leg';
  let legIndex = at.itemIndex;
  while (legIndex >= 0 && !isLeg(legIndex)) legIndex--;
  // Before the first leg its vehicle is ready to go.
  if (legIndex < 0) legIndex = view.items.findIndex(({ kind }) => kind === 'leg');
  const leg = view.items[legIndex];
  if (leg?.kind !== 'leg') return null;

  const { seconds } = view.schedule;
  const start = seconds[legIndex];
  // The end itself belongs to the next item.
  const end = start + (seconds[legIndex + 1] - start) * 0.999;
  const clamp = (value: number) => Math.min(end, Math.max(start, value));
  const now = clamp(playhead);
  const heading =
    directionOf(view, clamp(now - WINDOW_SECONDS), clamp(now + WINDOW_SECONDS)) ??
    directionOf(view, start, end);
  return { mode: leg.mode, position: at.position, heading, isHidden: at.isHidden };
}

function directionOf(view: JourneyView, from: number, to: number): Vec3 | null {
  const a = locate(view, from)?.position;
  const b = locate(view, to)?.position;
  if (!a || !b) return null;
  const move: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  return Math.hypot(...move) < MIN_MOVE ? null : normalize(move);
}

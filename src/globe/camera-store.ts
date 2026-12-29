import { create } from 'zustand';
import { type Cap, type Vec3, EARTH_RADIUS_KM, toUnit } from '@/domain/geo';
import type { LatLng } from '@/domain/types';
import {
  type Shot,
  MIN_FOLLOW_SPAN_KM,
  WORLD_SPAN_KM,
  clampSpan,
  pan,
  shotOf,
  shotToward,
} from './camera-model';

type Covered = { top: number; bottom: number; right: number; edge: number };

/** The rig moves the camera toward `goal`. */
export const useCameraStore = create<{
  goal: Shot;
  isFollowing: boolean;
  /** How much of the window the panels cover, from each of these sides. `edge` is
   * the space that the controls keep to the left and right, because of a notch. */
  covered: Covered;
}>(() => ({
  goal: { center: toUnit(15, 95), spanKm: WORLD_SPAN_KM },
  isFollowing: true,
  covered: { top: 0, bottom: 0, right: 0, edge: 0 },
}));

const { getState, setState } = useCameraStore;

export const setFollowing = (isFollowing: boolean) => setState({ isFollowing });
export const setCovered = (part: Partial<Covered>) =>
  setState(({ covered }) => ({ covered: { ...covered, ...part } }));
/** Used by the follow logic, so it does not stop the follow. */
export const steerTo = (goal: Shot) => setState({ goal });
export const showCap = (cap: Cap) => setState({ goal: shotOf(cap) });

/** Shows a part of the journey and keeps following from there. */
export const focusOn = (cap: Cap, position: Vec3) =>
  setState({ goal: shotToward(cap, position), isFollowing: true });

/** A hidden place stays where it is not seen, so the camera does not go there. */
export function showPlace({ at, isHidden }: { at: LatLng; isHidden?: boolean }) {
  if (isHidden) return;
  const spanKm = Math.min(getState().goal.spanKm, MIN_FOLLOW_SPAN_KM);
  setState({ goal: { center: toUnit(at.lat, at.lng), spanKm }, isFollowing: false });
}

/** Zooms in until places that are drawn as one come apart. */
export function openCluster(cap: Cap) {
  const spanKm = 2 * EARTH_RADIUS_KM * cap.radius * 1.7;
  // At least one step closer, also when the places are far apart on a tilted map.
  const closer = Math.min(spanKm, getState().goal.spanKm / 2);
  setState({ goal: { center: cap.center, spanKm: clampSpan(closer) }, isFollowing: false });
}

export function zoomBy(factor: number) {
  const { goal } = getState();
  setState({ goal: { ...goal, spanKm: clampSpan(goal.spanKm * factor) }, isFollowing: false });
}

export function panBy(east: number, north: number) {
  setState({ goal: pan(getState().goal, east, north), isFollowing: false });
}

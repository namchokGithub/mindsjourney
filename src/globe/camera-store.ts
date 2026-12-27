import { create } from 'zustand';
import { type Cap, type Vec3, toUnit } from '@/domain/geo';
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

/** The rig moves the camera toward `goal`. */
export const useCameraStore = create<{
  goal: Shot;
  isFollowing: boolean;
  /** Height at the bottom of the window that the panels cover. */
  coveredPixels: number;
}>(() => ({
  goal: { center: toUnit(15, 95), spanKm: WORLD_SPAN_KM },
  isFollowing: true,
  coveredPixels: 0,
}));

const { getState, setState } = useCameraStore;

export const setFollowing = (isFollowing: boolean) => setState({ isFollowing });
export const setCovered = (coveredPixels: number) => setState({ coveredPixels });
/** Used by the follow logic, so it does not stop the follow. */
export const steerTo = (goal: Shot) => setState({ goal });
export const showCap = (cap: Cap) => setState({ goal: shotOf(cap) });

/** Shows a part of the journey and keeps following from there. */
export const focusOn = (cap: Cap, position: Vec3) =>
  setState({ goal: shotToward(cap, position), isFollowing: true });

export function showPlace(at: LatLng) {
  const spanKm = Math.min(getState().goal.spanKm, MIN_FOLLOW_SPAN_KM);
  setState({ goal: { center: toUnit(at.lat, at.lng), spanKm }, isFollowing: false });
}

export function zoomBy(factor: number) {
  const { goal } = getState();
  setState({ goal: { ...goal, spanKm: clampSpan(goal.spanKm * factor) }, isFollowing: false });
}

export function panBy(east: number, north: number) {
  setState({ goal: pan(getState().goal, east, north), isFollowing: false });
}

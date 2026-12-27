import { useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import type { Shot } from './camera-model';
import { useShotFrame } from './use-shot-frame';

/** Picking names takes longer than moving them, so it waits for the camera to rest. */
const REST_MS = 120;
/** During playback the camera never rests. */
const MOVING_PICK_MS = 700;

/** Runs `pick` after the camera or the version changed, but not in every frame. */
export function useSettledPick(versionOf: () => string, pick: (shot: Shot) => void) {
  const { camera, invalidate } = useThree();
  const last = useRef({
    shot: null as Shot | null,
    slide: '',
    version: '',
    pickedAt: 0,
    isStale: true,
  });
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  useShotFrame((shot) => {
    const state = last.current;
    const now = performance.now();
    const version = versionOf();
    // A panel that opens or closes slides the picture, but the camera shows the same shot.
    const slide = camera.projectionMatrix.elements.slice(8, 10).join(' ');
    const isMoving =
      state.shot?.center !== shot.center ||
      state.shot.spanKm !== shot.spanKm ||
      state.slide !== slide;
    if (isMoving || state.version !== version) state.isStale = true;
    state.shot = { ...shot };
    state.slide = slide;
    state.version = version;
    if (state.isStale && now - state.pickedAt > (isMoving ? MOVING_PICK_MS : REST_MS)) {
      pick(shot);
      state.pickedAt = now;
      state.isStale = isMoving;
    }
    if (state.isStale) {
      // One more frame after the last movement.
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(invalidate, REST_MS + 20);
    }
  });
}

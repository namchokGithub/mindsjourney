import { useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { type PerspectiveCamera, Ray, Sphere, Vector3 } from 'three';
import { type Vec3, GLOBE_RADIUS } from '@/domain/geo';
import { usePlaybackStore } from '@/playback/store';
import { locate } from '@/view/locate';
import { useViewStore } from '@/view/store';
import { type Shot, approach, distanceFor, isSettled, pan, pitchFor } from './camera-model';
import { panBy, steerTo, useCameraStore, zoomBy } from './camera-store';
import { cutShot, followShot } from './follow-shot';
import { useShot, useShotFrame } from './use-shot-frame';

const CLICK_PIXELS = 5;
/** How fast the camera closes in on its goal, per second. It is slow for a goal that jumps. */
const JUMP_RATE = 3.2;
/** The follow goal moves smoothly by itself, so the camera can stay close to it. */
const FOLLOW_RATE = 12;

function placeCamera(camera: PerspectiveCamera, { center, spanKm }: Shot) {
  const distance = distanceFor(spanKm, camera.aspect);
  const pitch = pitchFor(spanKm);
  const up = new Vector3(...center);
  const north = new Vector3(0, 1, 0).addScaledVector(up, -center[1]).normalize();
  const target = up.clone().multiplyScalar(GLOBE_RADIUS);
  camera.position
    .copy(target)
    .addScaledVector(up, distance * Math.cos(pitch))
    .addScaledVector(north, -distance * Math.sin(pitch));
  camera.up.copy(north);
  camera.lookAt(target);
  // A fixed near plane would cut off the ground at city scale.
  camera.near = distance * 0.05;
  camera.far = distance + GLOBE_RADIUS * 2.5;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}

const WIDE_PIXELS = 1024;

/** Centers the globe in the part of the window that the panels leave free. */
function centerInFreeSpace(
  camera: PerspectiveCamera,
  width: number,
  height: number,
  covered: { bottom: number; right: number },
  isEmpty: boolean,
) {
  let [x, y] = [covered.right / 2, covered.bottom / 2];
  if (isEmpty) [x, y] = width >= WIDE_PIXELS ? [-width * 0.22, 0] : [0, height * 0.24];
  camera.setViewOffset(width, height, x, y, width, height);
}

function usePointerControls(onClick: (x: number, y: number) => void) {
  const element = useThree((state) => state.gl.domElement);

  useEffect(() => {
    const pointers = new Map<number, { x: number; y: number }>();
    let travelled = 0;
    const gap = () => {
      const [a, b] = [...pointers.values()];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    const onDown = (event: PointerEvent) => {
      // The other buttons belong to the menu.
      if (event.button !== 0) return;
      element.setPointerCapture(event.pointerId);
      if (pointers.size === 0) travelled = 0;
      pointers.set(event.pointerId, { x: event.offsetX, y: event.offsetY });
    };
    const onMove = (event: PointerEvent) => {
      const last = pointers.get(event.pointerId);
      if (!last) return;
      const before = pointers.size === 2 ? gap() : 0;
      const [dx, dy] = [event.offsetX - last.x, event.offsetY - last.y];
      pointers.set(event.pointerId, { x: event.offsetX, y: event.offsetY });
      travelled += Math.hypot(dx, dy);
      if (travelled < CLICK_PIXELS) return;
      const size = Math.min(element.clientWidth, element.clientHeight) * pointers.size;
      panBy(-dx / size, dy / size);
      if (before > 0) zoomBy(before / Math.max(1, gap()));
    };
    const onUp = (event: PointerEvent) => {
      const wasLast = pointers.delete(event.pointerId) && pointers.size === 0;
      if (event.type === 'pointerup' && wasLast && travelled < CLICK_PIXELS) {
        onClick(event.offsetX, event.offsetY);
      }
    };
    // A menu swallows the end of the press that opened it.
    const onMenu = () => pointers.clear();
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const pixels =
        event.deltaMode === WheelEvent.DOM_DELTA_LINE ? event.deltaY * 16 : event.deltaY;
      zoomBy(Math.exp(Math.max(-120, Math.min(120, pixels)) * 0.003));
    };
    element.addEventListener('pointerdown', onDown);
    element.addEventListener('pointermove', onMove);
    element.addEventListener('pointerup', onUp);
    element.addEventListener('pointercancel', onUp);
    element.addEventListener('contextmenu', onMenu);
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      element.removeEventListener('pointerdown', onDown);
      element.removeEventListener('pointermove', onMove);
      element.removeEventListener('pointerup', onUp);
      element.removeEventListener('pointercancel', onUp);
      element.removeEventListener('contextmenu', onMenu);
      element.removeEventListener('wheel', onWheel);
    };
  }, [element, onClick]);
}

export function CameraRig({ onClick }: { onClick: (x: number, y: number) => void }) {
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const invalidate = useThree((state) => state.invalidate);
  const size = useThree((state) => state.size);
  const shot = useShot();
  const reduceMotion = useRef(matchMedia('(prefers-reduced-motion: reduce)'));
  const lastItem = useRef(-1);
  const followed = useRef({ view: null as unknown, speed: 0, playhead: 0, duration: 0 });
  const covered = useRef(useCameraStore.getState().covered);
  usePointerControls(onClick);

  useEffect(() => {
    const stops = [
      useCameraStore.subscribe(() => invalidate()),
      usePlaybackStore.subscribe(() => invalidate()),
      useViewStore.subscribe(() => invalidate()),
    ];
    return () => stops.forEach((stop) => stop());
  }, [invalidate]);

  useShotFrame((_, delta) => {
    // The first frame after a pause reports the whole pause.
    const step = Math.min(delta, 0.05);
    const { status, seconds, speed } = usePlaybackStore.getState();
    const { view, status: viewStatus } = useViewStore.getState();
    const { isFollowing, goal: currentGoal } = useCameraStore.getState();
    const isCalm = reduceMotion.current.matches;

    const last = followed.current;
    const moved = seconds - last.playhead;
    const isSteady =
      isFollowing &&
      status === 'playing' &&
      view === last.view &&
      speed === last.speed &&
      moved >= 0 &&
      moved < speed * 0.5;
    const duration = isSteady ? last.duration + step : 0;
    followed.current = { view, speed, playhead: seconds, duration };

    if (view && isFollowing && status === 'playing') {
      const itemIndex = locate(view, seconds)?.itemIndex ?? -1;
      if (!isCalm || itemIndex !== lastItem.current) {
        const next = (isCalm ? cutShot : followShot)(view, seconds, speed);
        if (next) steerTo(next);
      }
      lastItem.current = itemIndex;
    } else if (viewStatus === 'empty' && isFollowing && !isCalm) {
      steerTo(pan(currentGoal, step * 0.03, 0));
    }

    const { goal } = useCameraStore.getState();
    if (isSettled(shot.current, goal)) shot.current = goal;
    else {
      const rate = JUMP_RATE + (FOLLOW_RATE - JUMP_RATE) * Math.min(1, duration);
      shot.current = approach(shot.current, goal, isCalm ? 1 : 1 - Math.exp(-step * rate));
      invalidate();
    }
    const { bottom, right } = covered.current;
    const target = useCameraStore.getState().covered;
    const [up, left] = [target.bottom - bottom, target.right - right];
    if (Math.hypot(up, left) < 0.5 || isCalm) covered.current = target;
    else {
      const share = 1 - Math.exp(-step * 8);
      covered.current = {
        ...target,
        bottom: bottom + up * share,
        right: right + left * share,
      };
      invalidate();
    }
    centerInFreeSpace(camera, size.width, size.height, covered.current, viewStatus !== 'ready');
    placeCamera(camera, shot.current);
  });

  return null;
}

/** Pixel position of a point on the globe, or null when it is out of view or behind the horizon. */
export function project(camera: PerspectiveCamera, unit: Vec3, width: number, height: number) {
  const { x, y, z } = camera.position;
  const facing = unit[0] * x + unit[1] * y + unit[2] * z;
  if (facing <= GLOBE_RADIUS) return null;
  const point = new Vector3(...unit).multiplyScalar(GLOBE_RADIUS).project(camera);
  if (Math.abs(point.x) > 1 || Math.abs(point.y) > 1) return null;
  return { x: ((point.x + 1) / 2) * width, y: ((1 - point.y) / 2) * height };
}

const GLOBE = new Sphere(new Vector3(), GLOBE_RADIUS);

/** The point of the globe under a pixel, or null next to the globe. The reverse of `project`. */
export function unproject(
  camera: PerspectiveCamera,
  x: number,
  y: number,
  width: number,
  height: number,
): Vec3 | null {
  const toward = new Vector3((x / width) * 2 - 1, 1 - (y / height) * 2, 0.5).unproject(camera);
  const ray = new Ray(camera.position, toward.sub(camera.position).normalize());
  return ray.intersectSphere(GLOBE, new Vector3())?.normalize().toArray() ?? null;
}

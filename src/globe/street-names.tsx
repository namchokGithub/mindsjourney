import { useThree } from '@react-three/fiber';
import { type RefObject, useEffect, useRef } from 'react';
import type { PerspectiveCamera } from 'three';
import type { Shot } from './camera-model';
import { project } from './camera-rig';
import { labelSpace } from './label-space';
import type { StreetName } from './street-cells';
import { useShotFrame } from './use-shot-frame';

const MAX_NAMES = 40;
const PIXELS_PER_NAME = 20_000;
/** Names of each level appear below this width of visible ground. */
const NAME_SPAN_KM = [40, 26, 16, 10, 3.5, 2.6];
const CHARACTER_WIDTH = 6;
const HEIGHT = 16;
/** The same name appears again only this far away. */
const REPEAT_PIXELS = 260;
/** A name may be a little longer than its road. */
const MIN_ROAD_SHARE = 0.75;
/** Picking names takes longer than moving them, so it waits for the camera to rest. */
const REST_MS = 120;
/** During playback the camera never rests. */
const MOVING_PICK_MS = 700;

type Spot = { x: number; y: number; angle: number };
type Shown = { name: StreetName; element: HTMLSpanElement };

const widthOf = (text: string) => text.length * CHARACTER_WIDTH + 8;

/** Points along the name, close enough together to find every overlap. */
function pointsAlong({ x, y, angle }: Spot, width: number) {
  const count = Math.max(1, Math.ceil(width / HEIGHT));
  return Array.from({ length: count + 1 }, (_, i) => {
    const away = (i / count - 0.5) * width;
    return { x: x + Math.cos(angle) * away, y: y + Math.sin(angle) * away };
  });
}

/** Street names that follow the direction of their road. */
export function StreetNames({
  camera,
  container,
  names,
}: {
  camera: PerspectiveCamera;
  container: RefObject<HTMLDivElement | null>;
  /** The names of all cells in view, for each pack. */
  names: RefObject<Record<string, StreetName[]>>;
}) {
  const { invalidate } = useThree();
  const { width, height } = useThree((state) => state.size);
  const shown = useRef<Shown[]>([]);
  const last = useRef<{ shot: Shot | null; count: number; pickedAt: number; isStale: boolean }>({
    shot: null,
    count: 0,
    pickedAt: 0,
    isStale: true,
  });
  const timer = useRef(0);

  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
      for (const { element } of shown.current) element.remove();
      shown.current = [];
    },
    [],
  );

  const spotOf = ({ ends }: StreetName): Spot | null => {
    const a = project(camera, ends[0], width, height);
    const b = a && project(camera, ends[1], width, height);
    if (!a || !b) return null;
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    const isUpsideDown = Math.abs(angle) > Math.PI / 2;
    return {
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2,
      angle: isUpsideDown ? angle - Math.sign(angle) * Math.PI : angle,
    };
  };

  const pick = (spanKm: number) => {
    const metersPerPixel = (spanKm * 1000) / Math.min(width, height);
    const candidates = Object.values(names.current)
      .flat()
      .filter(
        ({ level, text, meters }) =>
          spanKm < NAME_SPAN_KM[level] && meters / metersPerPixel > widthOf(text) * MIN_ROAD_SHARE,
      )
      .sort((a, b) => a.level - b.level || b.meters - a.meters);
    const limit = Math.min(MAX_NAMES, (width * height) / PIXELS_PER_NAME);
    const taken: { x: number; y: number }[] = [];
    const picked: StreetName[] = [];
    const places = new Map<string, Spot[]>();
    for (const name of candidates) {
      if (picked.length >= limit) break;
      const spot = spotOf(name);
      if (!spot) continue;
      const same = places.get(name.text) ?? [];
      if (same.some(({ x, y }) => Math.hypot(x - spot.x, y - spot.y) < REPEAT_PIXELS)) continue;
      const points = pointsAlong(spot, widthOf(name.text));
      const collides = points.some(
        ({ x, y }) =>
          taken.some((other) => Math.hypot(other.x - x, other.y - y) < HEIGHT) ||
          labelSpace.boxes.some(
            (box) => Math.abs(box.y - y) < HEIGHT && x > box.x - 6 && x < box.x + box.width + 6,
          ),
      );
      if (collides) continue;
      taken.push(...points);
      picked.push(name);
      places.set(name.text, [...same, spot]);
    }
    const previous = new Map(shown.current.map((entry) => [entry.name, entry]));
    shown.current = picked.map((name) => {
      const existing = previous.get(name);
      previous.delete(name);
      if (existing) return existing;
      const element = document.createElement('span');
      element.className = 'globe-street';
      element.textContent = name.text;
      container.current?.append(element);
      return { name, element };
    });
    for (const { element } of previous.values()) element.remove();
  };

  useShotFrame((shot) => {
    const state = last.current;
    const now = performance.now();
    const count = Object.values(names.current).reduce((sum, { length }) => sum + length, 0);
    const isMoving = state.shot?.center !== shot.center || state.shot.spanKm !== shot.spanKm;
    if (isMoving || state.count !== count) state.isStale = true;
    state.shot = { ...shot };
    state.count = count;
    if (state.isStale && now - state.pickedAt > (isMoving ? MOVING_PICK_MS : REST_MS)) {
      pick(shot.spanKm);
      state.pickedAt = now;
      state.isStale = isMoving;
    }
    if (state.isStale) {
      // One more frame after the last movement.
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(invalidate, REST_MS + 20);
    }
    for (const { name, element } of shown.current) {
      const spot = spotOf(name);
      element.style.visibility = spot ? 'visible' : 'hidden';
      if (spot)
        element.style.transform = `translate(${spot.x.toFixed(1)}px, ${spot.y.toFixed(1)}px) translate(-50%, -50%) rotate(${spot.angle.toFixed(3)}rad)`;
    }
  });

  return null;
}

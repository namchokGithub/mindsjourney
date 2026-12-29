import { EARTH_RADIUS_KM } from './geo';
import type { EpochMs, LatLng } from './types';

/** What the user can choose. */
export const HIDDEN_RADII_KM = [0.5, 1, 2, 4, 8] as const;
export type HiddenRadiusKm = (typeof HIDDEN_RADII_KM)[number];
export const DEFAULT_HIDDEN_RADIUS_KM: HiddenRadiusKm = 2;
/**
 * How far the hidden circle is from the place, as a share of its radius, so that its middle does not
 * give the place away.
 */
const MIN_SHIFT = 0.2;
const MAX_SHIFT = 0.5;

const KM_PER_DEGREE = (EARTH_RADIUS_KM * Math.PI) / 180;

export type PrivatePlace = { placeKey: string; at: LatLng };
export type HiddenCircle = { center: LatLng; radiusKm: number };
/** `points` holds longitude, latitude pairs, with one time each. */
export type TimedLine = { isEstimated: boolean; points: [number, number][]; times: EpochMs[] };
type Km = [number, number];

/** FNV-1a. Gives the same number from 0 to 1 for the same text. */
function hash(text: string): number {
  let value = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) value = Math.imul(value ^ text.charCodeAt(i), 0x01000193);
  // The last characters change only the low bits, so mix them into the high ones.
  value = Math.imul(value ^ (value >>> 15), 0x2c1b3c6d);
  value = Math.imul(value ^ (value >>> 12), 0x297a2d39);
  return ((value ^ (value >>> 15)) >>> 0) / 2 ** 32;
}

/** A flat map in km around `origin`. Good enough for the few km around a hidden place. */
function flatten(origin: LatLng) {
  const kmPerLng = KM_PER_DEGREE * Math.cos((origin.lat * Math.PI) / 180);
  return {
    toKm: ([lng, lat]: [number, number]): Km => [
      (((((lng - origin.lng + 540) % 360) + 360) % 360) - 180) * kmPerLng,
      (lat - origin.lat) * KM_PER_DEGREE,
    ],
    toPoint: ([x, y]: Km): [number, number] => [
      origin.lng + x / kmPerLng,
      origin.lat + y / KM_PER_DEGREE,
    ],
  };
}

/** The parts of the way from `a` to `b` outside the circle around zero, as shares of the way. */
function outsideParts([ax, ay]: Km, [bx, by]: Km, radiusKm: number): [number, number][] {
  const [dx, dy] = [bx - ax, by - ay];
  const a = dx * dx + dy * dy;
  const b = ax * dx + ay * dy;
  const c = ax * ax + ay * ay - radiusKm ** 2;
  if (a === 0) return c > 0 ? [[0, 1]] : [];
  const root = b * b - a * c;
  if (root <= 0) return [[0, 1]];
  const enter = (-b - Math.sqrt(root)) / a;
  const leave = (-b + Math.sqrt(root)) / a;
  if (leave <= 0 || enter >= 1) return [[0, 1]];
  const parts: [number, number][] = [];
  if (enter > 0) parts.push([0, enter]);
  if (leave < 1) parts.push([leave, 1]);
  return parts;
}

export function kmBetween(a: LatLng, b: LatLng): number {
  const [x, y] = flatten(a).toKm([b.lng, b.lat]);
  return Math.hypot(x, y);
}

export const isInCircle = (at: LatLng, { center, radiusKm }: HiddenCircle): boolean =>
  kmBetween(center, at) < radiusKm;

/** `angle` is in radians and goes from east to north. The routes stop on this edge. */
export function pointOnEdge({ center, radiusKm }: HiddenCircle, angle: number): LatLng {
  const [lng, lat] = flatten(center).toPoint([
    Math.cos(angle) * radiusKm,
    Math.sin(angle) * radiusKm,
  ]);
  return { lat, lng };
}

/**
 * The circles to hide. They are the same each time with the same `salt` and radius, because several
 * circles around one place would narrow it down. Each radius has its own direction. With the same
 * one, two radii would point at the place. For the same reason a place that lies well
 * inside the circle of an earlier one gets none of its own: a home without a place id has a new key
 * for each visit.
 */
export function findHiddenCircles(
  places: PrivatePlace[],
  salt: string,
  radiusKm: number,
): HiddenCircle[] {
  const circles: HiddenCircle[] = [];
  for (const { placeKey, at } of places) {
    if (circles.some(({ center }) => kmBetween(center, at) < radiusKm * (1 - MIN_SHIFT))) continue;
    const angle = hash(`${salt} ${radiusKm} angle ${placeKey}`) * 2 * Math.PI;
    const share = hash(`${salt} ${radiusKm} shift ${placeKey}`);
    const shift = radiusKm * (MIN_SHIFT + share * (MAX_SHIFT - MIN_SHIFT));
    const [lng, lat] = flatten(at).toPoint([Math.cos(angle) * shift, Math.sin(angle) * shift]);
    circles.push({ center: { lat, lng }, radiusKm });
  }
  return circles;
}

/** The parts of the line outside the circle. */
export function hideInLine<Line extends TimedLine>(
  line: Line,
  { center, radiusKm }: HiddenCircle,
): Line[] {
  const { toKm, toPoint } = flatten(center);
  let points = line.points.map(toKm);
  const last = points.length - 1;
  const isInside = points.map(([x, y]) => Math.hypot(x, y) < radiusKm);
  const isTouched = points.some((point, i) => {
    if (i === 0) return isInside[0];
    const parts = outsideParts(points[i - 1], point, radiusKm);
    return parts.length !== 1 || parts[0][0] > 0 || parts[0][1] < 1;
  });
  if (!isTouched) return [line];

  // An estimated line is straight. Cut short, it would still point at the hidden place, so turn all
  // of it towards the middle of the circle.
  if (line.isEstimated) {
    const start = isInside[0] ? points[0] : [0, 0];
    const end = isInside[last] ? points[last] : [0, 0];
    points = points.map(([x, y], i) => {
      const share = i / last;
      return [
        x - start[0] * (1 - share) - end[0] * share,
        y - start[1] * (1 - share) - end[1] * share,
      ];
    });
  }
  // The same for the piece of a recorded line that enters the circle.
  const turned = points.map((point, i): Km => (isInside[i] ? [0, 0] : point));

  const lines: Line[] = [];
  let current: Line | null = null;
  for (let i = 1; i <= last; i++) {
    const [a, b] = [turned[i - 1], turned[i]];
    const [startTime, endTime] = [line.times[i - 1], line.times[i]];
    const parts = outsideParts(a, b, radiusKm);
    if (parts.length === 0) current = null;
    for (const [from, to] of parts) {
      const pointAt = (share: number) =>
        toPoint([a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share]);
      const timeAt = (share: number) => startTime + (endTime - startTime) * share;
      if (!current || from > 0) {
        current = { ...line, points: [pointAt(from)], times: [timeAt(from)] };
        lines.push(current);
      }
      current.points.push(pointAt(to));
      current.times.push(timeAt(to));
      if (to < 1) current = null;
    }
  }
  return lines;
}

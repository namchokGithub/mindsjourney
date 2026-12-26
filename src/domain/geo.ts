import type { LatLng } from './types';

export const EARTH_RADIUS_KM = 6371;
/** Radius of the globe in scene units. three-globe uses the same value. */
export const GLOBE_RADIUS = 100;

const RAD = Math.PI / 180;

export function haversineKm(a: LatLng, b: LatLng): number {
  const p = a.lat * RAD;
  const q = b.lat * RAD;
  const h =
    Math.sin((q - p) / 2) ** 2 +
    Math.cos(p) * Math.cos(q) * Math.sin(((b.lng - a.lng) * RAD) / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

export type Vec3 = [number, number, number];

/** Unit vector in the axis convention of three-globe `getCoords`. */
export function toUnit(lat: number, lng: number): Vec3 {
  const phi = (90 - lat) * RAD;
  const theta = (90 - lng) * RAD;
  const s = Math.sin(phi);
  return [s * Math.cos(theta), Math.cos(phi), s * Math.sin(theta)];
}

export function toLatLng([x, y, z]: Vec3): LatLng {
  const length = Math.hypot(x, y, z) || 1;
  const lng = 90 - Math.atan2(z, x) / RAD;
  return { lat: 90 - Math.acos(y / length) / RAD, lng: lng > 180 ? lng - 360 : lng };
}

export function normalize([x, y, z]: Vec3): Vec3 {
  const length = Math.hypot(x, y, z) || 1;
  return [x / length, y / length, z / length];
}

export function angleBetween(a: Vec3, b: Vec3): number {
  const cross = Math.hypot(
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  );
  return Math.atan2(cross, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]);
}

/** Point at fraction `t` of the great circle from `a` to `b`. */
export function slerp(a: Vec3, b: Vec3, t: number): Vec3 {
  const angle = angleBetween(a, b);
  if (angle < 1e-9) return a;
  // Antipodal points have no unique great circle. Any perpendicular direction is valid.
  if (Math.PI - angle < 1e-6) {
    const side: Vec3 = Math.abs(a[1]) < 0.9 ? normalize([a[2], 0, -a[0]]) : [1, 0, 0];
    return t < 0.5 ? slerp(a, side, t * 2) : slerp(side, b, t * 2 - 1);
  }
  const s = Math.sin(angle);
  const p = Math.sin((1 - t) * angle) / s;
  const q = Math.sin(t * angle) / s;
  return [a[0] * p + b[0] * q, a[1] * p + b[1] * q, a[2] * p + b[2] * q];
}

/** A circle on the globe. `radius` is an angle in radians. */
export type Cap = { center: Vec3; radius: number };

export function mergeCaps(a: Cap, b: Cap): Cap {
  const gap = angleBetween(a.center, b.center);
  if (gap + b.radius <= a.radius) return a;
  if (gap + a.radius <= b.radius) return b;
  const radius = (gap + a.radius + b.radius) / 2;
  return { center: slerp(a.center, b.center, (radius - a.radius) / gap), radius };
}

export function capOf(points: Iterable<Vec3>): Cap | null {
  let cap: Cap | null = null;
  for (const center of points) {
    const next = { center, radius: 0 };
    cap = cap ? mergeCaps(cap, next) : next;
  }
  return cap;
}

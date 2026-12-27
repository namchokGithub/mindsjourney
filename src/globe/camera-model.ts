import {
  type Cap,
  type Vec3,
  EARTH_RADIUS_KM,
  GLOBE_RADIUS,
  angleBetween,
  normalize,
  slerp,
  toLatLng,
  toUnit,
} from '@/domain/geo';

/** `spanKm` is the width of ground that fits the smaller side of the viewport. */
export type Shot = { center: Vec3; spanKm: number };

/** The follow camera never goes closer, because most of the map has no streets. */
export const MIN_FOLLOW_SPAN_KM = 20;
/** Close enough to read the names of small streets on a phone. */
export const MIN_SPAN_KM = 1;
export const WORLD_SPAN_KM = 16_000;
export const FIELD_OF_VIEW = 45;

const KM_TO_UNITS = GLOBE_RADIUS / EARTH_RADIUS_KM;
const MAX_LATITUDE = 86;

export const clampSpan = (spanKm: number) => Math.min(WORLD_SPAN_KM, Math.max(MIN_SPAN_KM, spanKm));

/** Leaves a margin so that routes do not touch the edge of the view. */
/** Fits the circle, with the center pulled toward a point on the route. */
export function shotToward(cap: Cap, position: Vec3): Shot {
  const shot = shotOf(cap);
  return { ...shot, center: slerp(shot.center, normalize(position), 0.35) };
}

export function shotOf(cap: Cap): Shot {
  // The visible width saturates as the globe curves away, so large areas need extra distance.
  const widthKm = 2 * EARTH_RADIUS_KM * Math.min(cap.radius, Math.PI / 2) * (1 + cap.radius * 0.5);
  return { center: cap.center, spanKm: clampSpan(Math.max(MIN_FOLLOW_SPAN_KM, widthKm * 1.7)) };
}

export function distanceFor(spanKm: number, aspect: number): number {
  const halfAngle = ((FIELD_OF_VIEW / 2) * Math.PI) / 180;
  return (spanKm * KM_TO_UNITS) / (2 * Math.tan(halfAngle) * Math.min(1, aspect));
}

/** Looks straight down at world scale and leans back near the ground. */
export function pitchFor(spanKm: number): number {
  const t = Math.min(1, Math.max(0, (3000 - spanKm) / 2600));
  return (32 * Math.PI * t * t * (3 - 2 * t)) / 180;
}

/** Moves toward `goal`. `amount` is 0 for no change and 1 for a cut. */
export function approach(shot: Shot, goal: Shot, amount: number): Shot {
  return {
    center: normalize(slerp(shot.center, goal.center, amount)),
    spanKm: shot.spanKm * (goal.spanKm / shot.spanKm) ** amount,
  };
}

export function isSettled(shot: Shot, goal: Shot): boolean {
  const offsetKm = angleBetween(shot.center, goal.center) * EARTH_RADIUS_KM;
  return offsetKm < goal.spanKm * 2e-4 && Math.abs(shot.spanKm / goal.spanKm - 1) < 2e-4;
}

/** Moves the center by a share of the visible width, to the east and to the north. */
export function pan(shot: Shot, east: number, north: number): Shot {
  const { lat, lng } = toLatLng(shot.center);
  const stepDegrees = (Math.min(shot.spanKm, 9000) / EARTH_RADIUS_KM) * (180 / Math.PI);
  const nextLat = Math.min(MAX_LATITUDE, Math.max(-MAX_LATITUDE, lat + north * stepDegrees));
  const nextLng = lng + (east * stepDegrees) / Math.max(0.15, Math.cos((nextLat * Math.PI) / 180));
  return { ...shot, center: toUnit(nextLat, nextLng) };
}

/** Largest round distance that is not longer than `maxKm`. */
export function niceDistance(maxKm: number): number {
  const power = 10 ** Math.floor(Math.log10(maxKm));
  return [5, 2, 1].map((factor) => factor * power).find((km) => km <= maxKm) ?? power;
}

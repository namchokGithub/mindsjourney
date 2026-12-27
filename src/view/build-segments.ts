import {
  type Vec3,
  EARTH_RADIUS_KM,
  GLOBE_RADIUS,
  angleBetween,
  slerp,
  toUnit,
} from '@/domain/geo';
import { type Leg, type StretchKind, TRANSPORT_MODES } from '@/domain/types';
import { countTrips } from './count-trips';
import type { SegmentSet } from './types';

/** A straight 25 km line stays within 13 m of the surface, so longer ones are split. */
const MAX_STEP = 25 / EARTH_RADIUS_KM;
const ARC_STEPS = 64;

type LegSegments = Omit<SegmentSet, 'trips' | 'items'> & { legs: Uint32Array };

function buildKind(legs: Leg[], kind: StretchKind): LegSegments {
  const positions: number[] = [];
  const distances: number[] = [];
  const starts: number[] = [];
  const ends: number[] = [];
  const modes: number[] = [];
  const legIndexes: number[] = [];
  let latest = -Infinity;

  for (const [legIndex, leg] of legs.entries()) {
    const mode = TRANSPORT_MODES.indexOf(leg.mode);
    for (const stretch of leg.stretches) {
      if (stretch.kind !== kind) continue;
      let travelled = 0;
      for (let i = 1; i < stretch.times.length; i++) {
        const [lat1, lng1, lat2, lng2] = stretch.coords.subarray(i * 2 - 2, i * 2 + 2);
        const a = toUnit(lat1, lng1);
        const b = toUnit(lat2, lng2);
        const angle = angleBetween(a, b);
        const isArc = kind === 'estimated' && leg.mode === 'flight';
        const steps = Math.max(isArc ? ARC_STEPS : 1, Math.ceil(angle / MAX_STEP));
        const height = isArc ? Math.min(0.12, angle * 0.2) : 0;
        const pointAt = (f: number): Vec3 => {
          const scale = GLOBE_RADIUS * (1 + height * Math.sin(Math.PI * f));
          const [x, y, z] = f === 0 ? a : f === 1 ? b : slerp(a, b, f);
          return [x * scale, y * scale, z * scale];
        };
        const startTime = stretch.times[i - 1];
        const duration = stretch.times[i] - startTime;
        let from = pointAt(0);
        for (let step = 1; step <= steps; step++) {
          const to = pointAt(step / steps);
          const length = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
          positions.push(...from, ...to);
          distances.push(travelled, (travelled += length));
          // Binary search needs sorted times, also when two exports overlap.
          const start = Math.max(latest, startTime + (duration * (step - 1)) / steps);
          latest = Math.max(start, startTime + (duration * step) / steps);
          starts.push(start);
          ends.push(latest);
          modes.push(mode);
          legIndexes.push(legIndex);
          from = to;
        }
      }
    }
  }
  return {
    positions: Float32Array.from(positions),
    distances: Float32Array.from(distances),
    starts: Float64Array.from(starts),
    ends: Float64Array.from(ends),
    modes: Uint8Array.from(modes),
    legs: Uint32Array.from(legIndexes),
  };
}

/** `itemOf` gives the index in the items of the view for each leg. */
export function buildSegments(legs: Leg[], itemOf: number[]): Record<StretchKind, SegmentSet> {
  const sets = [buildKind(legs, 'recorded'), buildKind(legs, 'estimated')];
  const trips = countTrips(sets);
  const [recorded, estimated] = sets.map(
    ({ positions, distances, starts, ends, modes, legs }, i): SegmentSet => ({
      positions,
      distances,
      starts,
      ends,
      modes,
      items: legs.map((leg) => itemOf[leg]),
      trips: trips[i],
    }),
  );
  return { recorded, estimated };
}

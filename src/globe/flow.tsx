import { useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { Color } from 'three';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import {
  type Vec3,
  EARTH_RADIUS_KM,
  GLOBE_RADIUS,
  angleBetween,
  normalize,
  slerp,
  toUnit,
} from '@/domain/geo';
import type { Flow, JourneyView } from '@/view/types';
import { setTripColor } from './trip-color';

/** Sideways distance of the middle of a curve from the straight way, as a share of its length. */
const BEND = 0.16;
const MIN_POINTS = 32;
/** Longer pieces would cut through the globe. */
const MAX_PIECE_KM = 25;
const WIDTH = { min: 1.5, max: 8 };

/** Without the pairs that are hidden in the same circle. They have no way between them. */
export const drawnFlows = ({ flows }: Pick<JourneyView, 'flows'>): Flow[] =>
  flows.filter(({ from, to }) => from.at.lat !== to.at.lat || from.at.lng !== to.at.lng);

/** A curve on the ground, so that it does not look like a recorded route. */
export function curveOf({ from, to }: Pick<Flow, 'from' | 'to'>): number[] {
  const a = toUnit(from.at.lat, from.at.lng);
  const b = toUnit(to.at.lat, to.at.lng);
  const angle = angleBetween(a, b);
  const side = normalize([
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ]);
  const pieces = Math.max(MIN_POINTS, Math.ceil((angle * EARTH_RADIUS_KM) / MAX_PIECE_KM));
  return Array.from({ length: pieces + 1 }, (_, i) => {
    const t = i / pieces;
    const offset = BEND * angle * 4 * t * (1 - t);
    const point = slerp(a, b, t).map((value, axis) => value + side[axis] * offset) as Vec3;
    return normalize(point).map((value) => value * GLOBE_RADIUS);
  }).flat();
}

function buildCurve(flow: Flow, maxTrips: number, order: number): Line2 {
  const color = new Color();
  setTripColor(color, flow.trips, maxTrips);
  const geometry = new LineGeometry();
  geometry.setPositions(curveOf(flow));
  const material = new LineMaterial({
    color,
    linewidth: WIDTH.min + (WIDTH.max - WIDTH.min) * Math.sqrt(flow.trips / maxTrips),
    // Drawn with the transparent objects, which the render order sorts above the map.
    transparent: true,
    depthWrite: false,
  });
  const line = new Line2(geometry, material);
  line.frustumCulled = false;
  line.renderOrder = order;
  return line;
}

/** The most frequent trips between places in the whole date range. Playback does not change it. */
export function FlowMap({ view }: { view: JourneyView }) {
  const invalidate = useThree((state) => state.invalidate);
  const lines = useMemo(() => {
    const flows = drawnFlows(view);
    // Above the routes and below the places. The most frequent pair comes last and stays on top.
    return flows.map((flow, i) => buildCurve(flow, flows[0].trips, 3.9 - (i / flows.length) * 0.5));
  }, [view]);

  useEffect(() => {
    invalidate();
    return () => {
      for (const { geometry, material } of lines) {
        geometry.dispose();
        material.dispose();
      }
    };
  }, [lines, invalidate]);

  return lines.map((line) => <primitive key={line.uuid} object={line} />);
}

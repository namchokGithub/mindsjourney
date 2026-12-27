import { useThree } from '@react-three/fiber';
import { Fragment, useEffect, useMemo } from 'react';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  LineBasicMaterial,
  LineSegments,
  NormalBlending,
} from 'three';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { upperBound } from '@/domain/search';
import { TRANSPORT_MODES } from '@/domain/types';
import { usePlaybackStore } from '@/playback/store';
import { type Located, locate } from '@/view/locate';
import type { JourneyView, SegmentSet } from '@/view/types';
import { useFogRoutesStore } from './fog-routes';
import { type MapLayerName, isOverview, useMapLayerStore } from './map-layers';
import { FOG_ROUTE_COLOR, MODE_COLORS, QUIET_ROUTE_COLOR } from './palette';
import { setTripColor } from './trip-color';
import { useShotFrame } from './use-shot-frame';

const MODE_RGB = TRANSPORT_MODES.map((mode) => new Color(MODE_COLORS[mode]));
const FOG_ROUTE_RGB = new Color(FOG_ROUTE_COLOR);
const QUIET_RGB = new Color(QUIET_ROUTE_COLOR);
const LINE_WIDTH = 1.8;
/** Thinner over explored ground, where the map matters more. */
const FOG_LINE_WIDTH = 1.2;
/** Length of a dash plus its gap, as a share of the visible width. */
const DASH_SHARE = 0.014;
/** Each layer costs time per segment. Longer journeys go without the glow to stay smooth. */
const MAX_GLOW_SEGMENTS = 40_000;

export function setDistances(geometry: LineSegmentsGeometry, distances: Float32Array) {
  const buffer = new InstancedInterleavedBuffer(distances, 2, 1);
  geometry.setAttribute('instanceDistanceStart', new InterleavedBufferAttribute(buffer, 1, 0));
  geometry.setAttribute('instanceDistanceEnd', new InterleavedBufferAttribute(buffer, 1, 1));
}

function buildColors(set: SegmentSet, layer: MapLayerName, maxTrips: number): Float32Array {
  const colors = new Float32Array(set.modes.length * 6);
  const color = new Color();
  set.modes.forEach((mode, i) => {
    if (layer === 'frequency') setTripColor(color, set.trips[i], maxTrips);
    else if (isOverview(layer)) color.copy(QUIET_RGB);
    else if (layer === 'exploration') color.copy(FOG_ROUTE_RGB);
    else color.copy(MODE_RGB[mode]);
    color.toArray(colors, i * 6);
    color.toArray(colors, i * 6 + 3);
  });
  return colors;
}

/** The whole route in thin lines. It stays faintly visible while the played part draws over it. */
function buildTrace(set: SegmentSet, colors: Float32Array) {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(set.positions, 3));
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  const material = new LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
  });
  const trace = new LineSegments(geometry, material);
  trace.frustumCulled = false;
  trace.renderOrder = 3;
  return trace;
}

type Style = { width: number; opacity: number; dashed?: boolean; isGlow?: boolean };

/** Keeps the dashes at the same size on the screen. */
export const dashScaleFor = (spanKm: number) => 1 / ((spanKm / 63.71) * DASH_SHARE);

export function makeLines(
  geometry: LineSegmentsGeometry,
  { width, opacity, dashed = false, isGlow = false }: Style,
) {
  const material = new LineMaterial({
    linewidth: width,
    vertexColors: true,
    transparent: true,
    opacity,
    dashed,
    dashSize: 0.55,
    gapSize: 0.45,
    depthWrite: false,
    // Additive blending turns places with many trips solid white, so only the faint glow uses it.
    blending: isGlow ? AdditiveBlending : NormalBlending,
  });
  const lines = new LineSegments2(geometry, material);
  lines.frustumCulled = false;
  lines.renderOrder = 3;
  return lines;
}

function buildRoute(set: SegmentSet, colors: Float32Array, dashed: boolean) {
  const geometry = new LineSegmentsGeometry();
  geometry.setPositions(set.positions);
  geometry.setColors(colors);
  setDistances(geometry, set.distances);
  return {
    set,
    colors,
    geometry,
    trace: buildTrace(set, colors),
    glow: makeLines(geometry, { width: 7, opacity: dashed ? 0.02 : 0.045, isGlow: true }),
    line: makeLines(geometry, { width: LINE_WIDTH, opacity: dashed ? 0.75 : 1, dashed }),
    tip: buildTip(dashed),
  };
}

function buildTip(dashed: boolean) {
  const geometry = new LineSegmentsGeometry();
  geometry.setPositions(new Float32Array(6));
  geometry.setColors(new Float32Array(6));
  setDistances(geometry, new Float32Array(2));
  return makeLines(geometry, { width: 2.6, opacity: 1, dashed });
}

function updateTip(tip: LineSegments2, at: Located | null, set: SegmentSet, colors: Float32Array) {
  const index = at?.active?.set === set ? at.active.index : -1;
  tip.visible = index >= 0;
  if (!at || index < 0) return;
  const { attributes } = tip.geometry;
  const write = (name: string, values: ArrayLike<number>) => {
    const { data } = attributes[name] as InterleavedBufferAttribute;
    data.array.set(values);
    data.needsUpdate = true;
  };
  const from = set.positions.subarray(index * 6, index * 6 + 3);
  const length = Math.hypot(...at.position.map((value, axis) => value - from[axis]));
  write('instanceStart', [...from, ...at.position]);
  write('instanceColorStart', colors.subarray(index * 6, index * 6 + 6));
  write('instanceDistanceStart', [set.distances[index * 2], set.distances[index * 2] + length]);
}

export function Routes({ view }: { view: JourneyView }) {
  const invalidate = useThree((state) => state.invalidate);
  const layer = useMapLayerStore((state) => state.name);
  const routes = useMemo(
    () =>
      [view.recorded, view.estimated].map((set) =>
        buildRoute(set, buildColors(set, layer, view.maxTrips), set === view.estimated),
      ),
    [view, layer],
  );

  useEffect(() => {
    invalidate();
    return () => {
      for (const { trace, glow, line, tip } of routes) {
        for (const lines of [trace, glow, line, tip]) {
          lines.geometry.dispose();
          lines.material.dispose();
        }
      }
    };
  }, [routes, invalidate]);

  const isFogged = layer === 'exploration';
  const isHidden = useFogRoutesStore((state) => state.name) === 'hidden' && isFogged;
  useEffect(() => invalidate(), [isHidden, invalidate]);
  const hasGlow =
    !isFogged && view.recorded.starts.length + view.estimated.starts.length <= MAX_GLOW_SEGMENTS;

  useShotFrame(({ spanKm }) => {
    const { status, seconds } = usePlaybackStore.getState();
    // Before the first play and after the end, the whole journey is lit.
    const showsAll = status === 'ended' || (status === 'paused' && seconds === 0);
    const at = showsAll ? null : locate(view, seconds);
    const dashScale = dashScaleFor(spanKm);
    for (const { set, colors, geometry, trace, glow, line, tip } of routes) {
      const count = at ? upperBound(set.ends, at.time) : set.starts.length;
      geometry.instanceCount = count;
      const isLit = count > 0 && !isOverview(layer) && !isHidden;
      line.visible = isLit;
      line.material.linewidth = isFogged ? FOG_LINE_WIDTH : LINE_WIDTH;
      glow.visible = hasGlow && isLit;
      // The trace would give away what is still under the fog.
      const hasTrace = isOverview(layer) || (at !== null && !isFogged);
      trace.visible = hasTrace && set.starts.length > 0;
      updateTip(tip, at, set, colors);
      line.material.dashScale = dashScale;
      tip.material.dashScale = dashScale;
    }
  });

  return routes.map(({ trace, glow, line, tip }, i) => (
    <Fragment key={i}>
      <primitive object={trace} />
      <primitive object={glow} />
      <primitive object={line} />
      <primitive object={tip} />
    </Fragment>
  ));
}

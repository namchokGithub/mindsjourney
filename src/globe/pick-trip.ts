import { Matrix4, type PerspectiveCamera } from 'three';
import { upperBound } from '@/domain/search';
import { usePlaybackStore } from '@/playback/store';
import { locate } from '@/view/locate';
import { type Trip, sameTrips, tripAt } from '@/view/trips';
import type { JourneyView } from '@/view/types';
import { curveOf, drawnFlows } from './flow';
import { useMapLayerStore } from './map-layers';
import { type Projection, pickLine } from './pick-line';

const PICK_PIXELS = 10;

/** Joins the points of a curve in pairs, as `pickLine` needs them. */
function toLines(points: number[]): number[] {
  const lines: number[] = [];
  for (let i = 3; i < points.length; i += 3) lines.push(...points.slice(i - 3, i + 3));
  return lines;
}

/** On the flow map a curve stands for many trips. The newest one opens. */
function pickFlow(view: JourneyView, projection: Projection, x: number, y: number) {
  let best: Trip | null = null;
  let bestPixels = PICK_PIXELS;
  for (const { from, to } of drawnFlows(view)) {
    const lines = toLines(curveOf({ from, to }));
    const picked = pickLine(lines, lines.length / 6, projection, x, y, bestPixels);
    // The most frequent pair comes first and lies on top, so it wins between equals.
    if (!picked || (best && picked.pixels === bestPixels)) continue;
    [best, bestPixels] = [sameTrips(view.items, { from, to })[0], picked.pixels];
  }
  return best;
}

/** Under the fog of the exploration layer, routes after the playhead are hidden. */
function hiddenAfter(view: JourneyView): number {
  const { status, seconds } = usePlaybackStore.getState();
  const showsAll = status === 'ended' || (status === 'paused' && seconds === 0);
  if (showsAll || useMapLayerStore.getState().name !== 'exploration') return Infinity;
  return locate(view, seconds)?.time ?? Infinity;
}

/** The trip under a pixel of the window, or null. */
export function pickTrip(
  view: JourneyView,
  camera: PerspectiveCamera,
  { clientWidth: width, clientHeight: height }: HTMLElement,
  x: number,
  y: number,
): Trip | null {
  const projection: Projection = {
    matrix: new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      .elements,
    camera: camera.position.toArray(),
    width,
    height,
  };
  if (useMapLayerStore.getState().name === 'flow') return pickFlow(view, projection, x, y);
  const time = hiddenAfter(view);
  let item = -1;
  let reach = PICK_PIXELS;
  for (const set of [view.estimated, view.recorded]) {
    const count = upperBound(set.ends, time);
    const picked = pickLine(set.positions, count, projection, x, y, reach);
    if (picked) [item, reach] = [set.items[picked.index], picked.pixels];
  }
  return tripAt(view.items, item);
}

import { useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { Color } from 'three';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { TRANSPORT_MODES } from '@/domain/types';
import type { TripRange } from '@/view/store';
import type { JourneyView, SegmentSet } from '@/view/types';
import { MODE_COLORS } from './palette';
import { dashScaleFor, makeLines, setDistances } from './routes';
import { useShotFrame } from './use-shot-frame';

/** Above the routes and the flow curves, below the places. */
const ORDER = 3.95;

function buildLines(set: SegmentSet, { first, last }: TripRange, dashed: boolean) {
  const picked = Array.from(set.items.keys()).filter(
    (i) => set.items[i] >= first && set.items[i] <= last,
  );
  if (picked.length === 0) return [];
  const geometry = new LineSegmentsGeometry();
  geometry.setPositions(picked.flatMap((i) => [...set.positions.subarray(i * 6, i * 6 + 6)]));
  const colors = picked.flatMap((i) => {
    const { r, g, b } = new Color(MODE_COLORS[TRANSPORT_MODES[set.modes[i]]]);
    return [r, g, b, r, g, b];
  });
  geometry.setColors(colors);
  setDistances(
    geometry,
    Float32Array.from(picked.flatMap((i) => [...set.distances.subarray(i * 2, i * 2 + 2)])),
  );
  const edge = makeLines(geometry, { width: 8, opacity: 1 });
  edge.material.vertexColors = false;
  edge.material.color.set('#ffffff');
  edge.renderOrder = ORDER;
  const core = makeLines(geometry, { width: 4, opacity: 1, dashed });
  core.renderOrder = ORDER + 0.01;
  return [edge, core];
}

/** Draws the selected trip with a white edge. */
export function TripHighlight({ view, trip }: { view: JourneyView; trip: TripRange }) {
  const invalidate = useThree((state) => state.invalidate);
  const lines = useMemo(
    () => [...buildLines(view.recorded, trip, false), ...buildLines(view.estimated, trip, true)],
    [view, trip],
  );

  useEffect(() => {
    invalidate();
    return () => {
      for (const { geometry, material } of lines) {
        geometry.dispose();
        material.dispose();
      }
      invalidate();
    };
  }, [lines, invalidate]);

  useShotFrame(({ spanKm }) => {
    for (const { material } of lines) material.dashScale = dashScaleFor(spanKm);
  });

  return lines.map((line) => <primitive key={line.uuid} object={line} />);
}

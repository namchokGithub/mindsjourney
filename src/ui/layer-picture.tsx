import type { ReactNode } from 'react';
import {
  CLUSTER_COLOR,
  FOG_COLORS,
  HEAT_COLORS,
  MODE_COLORS,
  QUIET_ROUTE_COLOR,
  TRIP_COLORS,
} from '@/globe/palette';
import type { MapLayerName } from '@/globe/map-layers';

/** The same made-up journey in every picture, so that only the way of showing it differs. */
const ROADS = [
  'M10 34 C20 30 20 22 31 22',
  'M31 22 C42 22 44 32 58 30',
  'M31 22 C34 14 44 14 50 8',
  'M58 30 C62 26 64 20 70 18',
];
const STOPS = [
  [10, 34],
  [31, 22],
  [58, 30],
  [50, 8],
  [70, 18],
];

const roads = (colorOf: (i: number) => string, widthOf: (i: number) => number) =>
  ROADS.map((d, i) => <path key={d} d={d} stroke={colorOf(i)} strokeWidth={widthOf(i)} />);

const HEAT = [
  { at: STOPS[1], radius: 13 },
  { at: STOPS[2], radius: 9 },
  { at: STOPS[3], radius: 6 },
];
const FLOWS = [
  { d: 'M10 34 Q16 18 31 22', color: TRIP_COLORS[3], width: 4 },
  { d: 'M31 22 Q46 16 58 30', color: TRIP_COLORS[1], width: 2.5 },
  { d: 'M31 22 Q34 8 50 8', color: TRIP_COLORS[0], width: 1.5 },
  { d: 'M50 8 Q66 6 70 18', color: TRIP_COLORS[0], width: 1.5 },
];

const quietRoads = (
  <g opacity={0.3}>
    {roads(
      () => QUIET_ROUTE_COLOR,
      () => 1,
    )}
  </g>
);
const stops = STOPS.map(([x, y]) => (
  <circle key={x} cx={x} cy={y} r={1.8} fill={CLUSTER_COLOR} stroke="none" />
));

const PICTURES: Record<MapLayerName, ReactNode> = {
  routes: (
    <>
      {roads(
        (i) => [MODE_COLORS.car, MODE_COLORS.train, MODE_COLORS.flight, MODE_COLORS.walking][i],
        () => 2,
      )}
      {stops}
    </>
  ),
  frequency: roads(
    (i) => TRIP_COLORS[[3, 2, 0, 1][i]],
    () => 2.5,
  ),
  heatmap: (
    <>
      <radialGradient id="layer-heat">
        <stop offset="0" stopColor={HEAT_COLORS[3]} />
        <stop offset="0.35" stopColor={HEAT_COLORS[2]} />
        <stop offset="0.65" stopColor={HEAT_COLORS[1]} stopOpacity={0.8} />
        <stop offset="1" stopColor={HEAT_COLORS[0]} stopOpacity={0} />
      </radialGradient>
      {quietRoads}
      {HEAT.map(({ at: [x, y], radius }) => (
        <circle key={x} cx={x} cy={y} r={radius} fill="url(#layer-heat)" stroke="none" />
      ))}
    </>
  ),
  exploration: (
    <>
      <rect width={80} height={44} fill={FOG_COLORS.fog} stroke="none" />
      {roads(
        () => FOG_COLORS.edge,
        () => 11,
      )}
      {roads(
        () => '#1f3354',
        () => 9,
      )}
      {roads(
        () => MODE_COLORS.car,
        () => 1.5,
      )}
    </>
  ),
  flow: (
    <>
      {FLOWS.map(({ d, color, width }) => (
        <path key={d} d={d} stroke={color} strokeWidth={width} />
      ))}
      {stops}
    </>
  ),
};

/** A drawing in the colors that the layer has on the globe. */
export function LayerPicture({ layer }: { layer: MapLayerName }) {
  return (
    <svg aria-hidden viewBox="0 0 80 44" fill="none" strokeLinecap="round" className="block w-full">
      {PICTURES[layer]}
    </svg>
  );
}

import type { TransportMode } from '@/domain/types';

/** Shared by the routes on the globe, the legend and the scrubber. */
export const MODE_COLORS: Record<TransportMode, string> = {
  walking: '#6ee787',
  running: '#c8f04f',
  cycling: '#2fd6b5',
  motorcycle: '#ffab4a',
  car: '#56c4ff',
  bus: '#b196ff',
  train: '#ff7eb0',
  subway: '#ff6a55',
  tram: '#e58bff',
  ferry: '#5a8cff',
  flight: '#ffe45e',
  other: '#a9b5cc',
};

export const PLACE_COLORS = { home: '#ffd9a0', work: '#a8c7ff', other: '#e8f0ff' };

/** The edge and the lock of the hidden ground around home and work. */
export const PRIVATE_COLOR = '#ffc46b';

/** From one trip to the most trips on one road. */
export const TRIP_COLORS = ['#3ddc97', '#ffe14d', '#ff9a3d', '#ff4a3d'];

/** From a short stay to the longest stay. Brighter is longer. */
export const HEAT_COLORS = ['#3b1a8f', '#b0278f', '#ff6b3d', '#ffe08a'];

/** The calendar, from a day without travel to the days with the most. Brighter is more. */
export const DAY_COLORS = ['#182338', '#23477f', '#3570c6', '#6ba8fa', '#c4e0ff'];

/** Ground without a visit in the exploration layer. */
export const FOG_COLOR = '#020308';
/** Routes over explored ground. */
export const FOG_ROUTE_COLOR = '#c3cad6';

/** Routes under the layers that use color for something else. */
export const QUIET_ROUTE_COLOR = '#c3cad6';

export const GLOBE_COLORS = {
  background: '#04070f',
  atmosphere: '#3f7fd0',
};

/** Several places that are drawn as one. The number on it is dark. */
export const CLUSTER_COLOR = '#dbe6fa';

/** The primary period, and the quiet other one. The charts dash the line of the other one too. */
export const COMPARE_COLORS = ['#5b9dff', '#66728c'];

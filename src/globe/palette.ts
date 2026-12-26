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

/** From one trip to the most trips on one road. */
export const TRIP_COLORS = ['#3ddc97', '#ffe14d', '#ff9a3d', '#ff4a3d'];

export const GLOBE_COLORS = {
  background: '#04070f',
  atmosphere: '#3f7fd0',
};

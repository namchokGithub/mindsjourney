import { createSavedChoice } from './saved-choice';

/** What the app draws on the ground from the user's own data. Works with every map style. */
export const MAP_LAYER_NAMES = ['routes', 'frequency', 'heatmap', 'exploration'] as const;
export type MapLayerName = (typeof MAP_LAYER_NAMES)[number];

export const { useChoice: useMapLayerStore, choose: setMapLayer } = createSavedChoice(
  'mindsjourney.map-layer',
  MAP_LAYER_NAMES,
);

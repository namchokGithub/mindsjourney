import { createSavedChoice } from './saved-choice';

/** What the app draws on the ground from the user's own data. Works with every map style. */
export const MAP_LAYER_NAMES = ['routes', 'frequency', 'heatmap', 'exploration', 'flow'] as const;
export type MapLayerName = (typeof MAP_LAYER_NAMES)[number];

/** Layers that show the whole date range at once, with faint gray routes under them. */
export const isOverview = (layer: MapLayerName) => layer === 'heatmap' || layer === 'flow';

export const mapLayerChoice = createSavedChoice('mindsjourney.map-layer', MAP_LAYER_NAMES);
export const { useChoice: useMapLayerStore, choose: setMapLayer } = mapLayerChoice;

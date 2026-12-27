import { mapLayerChoice } from './map-layers';
import { mapStyleChoice } from './map-styles';
import { poiChoice } from './poi-store';
import { streetsChoice } from './street-store';

/** Everything that the map panel sets. */
export function resetMap() {
  for (const { reset } of [mapStyleChoice, streetsChoice, poiChoice, mapLayerChoice]) reset();
}

export function useIsMapDefault(): boolean {
  const isDefault = [
    mapStyleChoice.useIsDefault(),
    streetsChoice.useIsDefault(),
    poiChoice.useIsDefault(),
    mapLayerChoice.useIsDefault(),
  ];
  return isDefault.every(Boolean);
}

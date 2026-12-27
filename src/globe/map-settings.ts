import { fogRoutesChoice } from './fog-routes';
import { mapLayerChoice } from './map-layers';
import { mapStyleChoice } from './map-styles';
import { poiChoice } from './poi-store';
import { streetsChoice } from './street-store';

/** Everything that the map panel sets. */
const CHOICES = [mapStyleChoice, streetsChoice, poiChoice, mapLayerChoice, fogRoutesChoice];

export function resetMap() {
  for (const { reset } of CHOICES) reset();
}

export function useIsMapDefault(): boolean {
  const isDefault = [
    mapStyleChoice.useIsDefault(),
    streetsChoice.useIsDefault(),
    poiChoice.useIsDefault(),
    mapLayerChoice.useIsDefault(),
    fogRoutesChoice.useIsDefault(),
  ];
  return isDefault.every(Boolean);
}

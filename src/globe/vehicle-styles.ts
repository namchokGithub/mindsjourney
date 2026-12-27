import { createSavedChoice } from './saved-choice';

/** What moves along the route during playback. The first one is the default. */
export const VEHICLE_STYLE_NAMES = ['model', 'dot', 'icon'] as const;
export type VehicleStyleName = (typeof VEHICLE_STYLE_NAMES)[number];

export const vehicleStyleChoice = createSavedChoice(
  'mindsjourney.vehicle-style',
  VEHICLE_STYLE_NAMES,
);
export const { useChoice: useVehicleStyleStore, choose: setVehicleStyle } = vehicleStyleChoice;

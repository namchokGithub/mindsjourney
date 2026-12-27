import { createSavedChoice } from './saved-choice';

/** What moves along the route during playback. */
export const VEHICLE_STYLE_NAMES = ['dot', 'icon', 'model'] as const;
export type VehicleStyleName = (typeof VEHICLE_STYLE_NAMES)[number];

export const vehicleStyleChoice = createSavedChoice(
  'mindsjourney.vehicle-style',
  VEHICLE_STYLE_NAMES,
);
export const { useChoice: useVehicleStyleStore, choose: setVehicleStyle } = vehicleStyleChoice;

import { Color } from 'three';
import { TRIP_COLORS } from './palette';

const TRIP_RGB = TRIP_COLORS.map((color) => new Color(color));

/** Logarithmic, because a daily commute would otherwise make all other roads look the same. */
export function setTripColor(target: Color, trips: number, maxTrips: number) {
  const share = maxTrips > 1 ? Math.log(trips) / Math.log(maxTrips) : 0;
  const at = share * (TRIP_RGB.length - 1);
  const index = Math.min(Math.floor(at), TRIP_RGB.length - 2);
  target.lerpColors(TRIP_RGB[index], TRIP_RGB[index + 1], at - index);
}

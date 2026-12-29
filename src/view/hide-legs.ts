import { EARTH_RADIUS_KM } from '@/domain/geo';
import { HIDDEN_KM, type TimedLine, hideInLine, kmBetween } from '@/domain/hidden-ground';
import type { LatLng, Leg, Stretch } from '@/domain/types';

const MARGIN_DEGREES = ((HIDDEN_KM * 1.1) / EARTH_RADIUS_KM) * (180 / Math.PI);

/** The middle of the hidden circle that the point is in, or null. */
export const hiddenCenterAt = (at: LatLng, centers: LatLng[]): LatLng | null =>
  centers.find((center) => kmBetween(center, at) < HIDDEN_KM) ?? null;

/** Saves the exact check for most of the many stretches. */
function comesNear({ coords }: Stretch, { lat, lng }: LatLng): boolean {
  const marginLng = MARGIN_DEGREES / Math.max(0.01, Math.cos((lat * Math.PI) / 180));
  // Points on the other side of the date line have another sign.
  if (Math.abs(lng) + marginLng > 180) return true;
  let [south, north, west, east] = [Infinity, -Infinity, Infinity, -Infinity];
  for (let i = 0; i < coords.length; i += 2) {
    south = Math.min(south, coords[i]);
    north = Math.max(north, coords[i]);
    west = Math.min(west, coords[i + 1]);
    east = Math.max(east, coords[i + 1]);
  }
  return (
    lat > south - MARGIN_DEGREES &&
    lat < north + MARGIN_DEGREES &&
    lng > west - marginLng &&
    lng < east + marginLng
  );
}

function hideInStretch(stretch: Stretch, center: LatLng): Stretch[] {
  if (!comesNear(stretch, center)) return [stretch];
  const { kind, coords, times } = stretch;
  const points = Array.from(times, (_, i): [number, number] => [coords[i * 2 + 1], coords[i * 2]]);
  const isEstimated = kind === 'estimated';
  // Nobody was on the straight way between two points, so passing the circle tells nothing.
  if (isEstimated && !points.some(([lng, lat]) => hiddenCenterAt({ lat, lng }, [center])))
    return [stretch];
  const line: TimedLine = { isEstimated, points, times: [...times] };
  return hideInLine(line, center).map((part) => ({
    kind,
    times: Float64Array.from(part.times),
    coords: Float64Array.from(part.points.flatMap(([lng, lat]) => [lat, lng])),
  }));
}

/** Cuts the hidden circles out of the routes. A leg inside a circle keeps no stretch. */
export const hideLegs = (legs: Leg[], centers: LatLng[]): Leg[] =>
  centers.length === 0
    ? legs
    : legs.map((leg) => ({
        ...leg,
        stretches: centers.reduce(
          (stretches, center) => stretches.flatMap((stretch) => hideInStretch(stretch, center)),
          leg.stretches,
        ),
      }));

import { haversineKm } from '@/domain/geo';
import type { LatLng } from '@/domain/types';

const MAX_CITY_KM = 50;
const KM_PER_DEGREE = 111;

/** A ring is a flat list of lng, lat pairs. The first ring of a polygon is its outline. */
export type Country = { code: string; name: string; polygons: Float64Array[][] };
export type City = {
  name: string;
  lat: number;
  lng: number;
  countryCode: string;
  population: number;
};

export type PlaceContext = { countryCode: string | null; nearestCity: string | null };

export type Box = { west: number; south: number; east: number; north: number };

function isInsideRing(ring: Float64Array, { lat, lng }: LatLng): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const [x1, y1, x2, y2] = [ring[i], ring[i + 1], ring[j], ring[j + 1]];
    if (y1 > lat !== y2 > lat && lng < ((x2 - x1) * (lat - y1)) / (y2 - y1) + x1) inside = !inside;
  }
  return inside;
}

/** A point in a hole is outside. */
export const isInsidePolygon = (rings: Float64Array[], at: LatLng) =>
  rings.reduce((inside, ring) => inside !== isInsideRing(ring, at), false);

export const isInBox = (box: Box, at: LatLng) =>
  at.lng >= box.west && at.lng <= box.east && at.lat >= box.south && at.lat <= box.north;

export function boundsOf(ring: Float64Array): Box {
  const box = { west: Infinity, south: Infinity, east: -Infinity, north: -Infinity };
  for (let i = 0; i < ring.length; i += 2) {
    box.west = Math.min(box.west, ring[i]);
    box.east = Math.max(box.east, ring[i]);
    box.south = Math.min(box.south, ring[i + 1]);
    box.north = Math.max(box.north, ring[i + 1]);
  }
  return box;
}

export function createPlaceLookup(countries: Country[], cities: City[]) {
  const polygons = countries.flatMap((country) =>
    country.polygons.map((rings) => ({ code: country.code, rings, box: boundsOf(rings[0]) })),
  );

  const countryAt = (at: LatLng): string | null => {
    for (const { code, rings, box } of polygons)
      if (isInBox(box, at) && isInsidePolygon(rings, at)) return code;
    return null;
  };

  const nearestCity = (at: LatLng): City | null => {
    let best: City | null = null;
    let bestKm = MAX_CITY_KM;
    for (const city of cities) {
      if (Math.abs(city.lat - at.lat) * KM_PER_DEGREE > bestKm) continue;
      const km = haversineKm(at, city);
      if (km <= bestKm) [best, bestKm] = [city, km];
    }
    return best;
  };

  return (at: LatLng): PlaceContext => {
    const city = nearestCity(at);
    return {
      // Simplified coastlines put some beaches in the sea. The nearest city settles those.
      countryCode: countryAt(at) ?? city?.countryCode ?? null,
      nearestCity: city?.name ?? null,
    };
  };
}

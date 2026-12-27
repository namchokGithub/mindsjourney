import type { LatLng } from '@/domain/types';
import { decodeLines } from './map-files';
import { type Box, boundsOf, isInBox, isInsidePolygon } from './place-lookup';

export type RegionKind = 'province' | 'state' | 'prefecture' | 'region';

/** What scripts/build-map-data.mjs writes. The rings of all regions follow in the same order. */
type CountryRegions = {
  code: string;
  continent: string;
  /** What most of its regions are. */
  kind: RegionKind;
  regions: { name: string; ringCounts: number[] }[];
};

export type RegionMap = {
  countries: (Omit<CountryRegions, 'regions'> & { regionNames: string[] })[];
  /** Index of the region in its country, or null when none is near. */
  regionAt: (countryCode: string, at: LatLng) => number | null;
};

/** Simplified coasts leave piers and beaches in the sea, and the sources disagree about borders. */
const MAX_OUTSIDE_KM = 20;
const KM_PER_DEGREE = 111;

export function decodeRegionPack(pack: ArrayBuffer): RegionMap {
  const namesLength = new DataView(pack).getUint32(0);
  const names = new TextDecoder().decode(new Uint8Array(pack, 4, namesLength));
  const countries = JSON.parse(names) as CountryRegions[];
  const rings = decodeLines(new Uint8Array(pack, 4 + namesLength));
  let next = 0;
  const areas = new Map<string, { region: number; rings: Float64Array[]; box: Box }[]>();
  for (const { code, regions } of countries) {
    const polygons = regions.flatMap(({ ringCounts }, region) =>
      ringCounts.map((count) => {
        const own = rings.slice(next, (next += count));
        return { region, rings: own, box: boundsOf(own[0]) };
      }),
    );
    areas.set(code, polygons);
  }

  const regionAt = (countryCode: string, at: LatLng): number | null => {
    const polygons = areas.get(countryCode) ?? [];
    for (const { region, rings, box } of polygons)
      if (isInBox(box, at) && isInsidePolygon(rings, at)) return region;

    const reach = MAX_OUTSIDE_KM / KM_PER_DEGREE;
    // A degree of longitude gets shorter towards the poles.
    const shrink = Math.max(0.01, Math.cos((at.lat * Math.PI) / 180));
    let nearest: number | null = null;
    let least = reach;
    for (const { region, rings, box } of polygons) {
      const isNear =
        at.lat > box.south - reach &&
        at.lat < box.north + reach &&
        at.lng > box.west - reach / shrink &&
        at.lng < box.east + reach / shrink;
      if (!isNear) continue;
      for (let i = 0; i + 3 < rings[0].length; i += 2) {
        const distance = distanceToSegment(rings[0], i, at, shrink);
        if (distance < least) [nearest, least] = [region, distance];
      }
    }
    return nearest;
  };
  return {
    countries: countries.map(({ regions, ...country }) => ({
      ...country,
      regionNames: regions.map(({ name }) => name),
    })),
    regionAt,
  };
}

/** In degrees of latitude. */
function distanceToSegment(ring: Float64Array, i: number, at: LatLng, shrink: number): number {
  const [x1, y1] = [(ring[i] - at.lng) * shrink, ring[i + 1] - at.lat];
  const [x2, y2] = [(ring[i + 2] - at.lng) * shrink, ring[i + 3] - at.lat];
  const [dx, dy] = [x2 - x1, y2 - y1];
  const squared = dx * dx + dy * dy;
  const f = squared === 0 ? 0 : Math.min(1, Math.max(0, -(x1 * dx + y1 * dy) / squared));
  return Math.hypot(x1 + dx * f, y1 + dy * f);
}

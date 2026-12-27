import type { GeoProjection } from 'd3-geo';
import { EARTH_RADIUS_KM } from '@/domain/geo';
import { fetchLines } from '@/places/map-files';

type Point = [number, number];
type Outline = { points: Point[]; west: number; east: number; south: number; north: number };

/** Gives the coasts and borders that a picture of this size can show. */
export type Outlines = (projection: GeoProjection, width: number, height: number) => Point[][];

/** Provinces would fill a wider map with lines. */
const MAX_PROVINCE_KM = 2000;

function toOutline(line: Float64Array): Outline {
  const outline: Outline = { points: [], west: 180, east: -180, south: 90, north: -90 };
  for (let i = 0; i < line.length; i += 2) {
    // The poles are endlessly far away on this map.
    const [lng, lat] = [line[i], Math.max(-85, Math.min(85, line[i + 1]))];
    outline.points.push([lng, lat]);
    outline.west = Math.min(outline.west, lng);
    outline.east = Math.max(outline.east, lng);
    outline.south = Math.min(outline.south, lat);
    outline.north = Math.max(outline.north, lat);
  }
  return outline;
}

/** Shortest way from one longitude to another, in degrees. */
const turn = (degrees: number) => ((((degrees + 180) % 360) + 360) % 360) - 180;

export function createOutlines(borders: Float64Array[], provinces: Float64Array[]): Outlines {
  const [wide, close] = [borders.map(toOutline), provinces.map(toOutline)];
  return (projection, width, height) => {
    const [centerLng, centerLat] = projection.invert!([width / 2, height / 2])!;
    const north = projection.invert!([width / 2, 0])![1];
    const south = projection.invert!([width / 2, height])![1];
    const halfDegrees = Math.min(180, (width / 2 / projection.scale()) * (180 / Math.PI));
    const isInView = (outline: Outline) =>
      outline.south <= north &&
      outline.north >= south &&
      Math.abs(turn((outline.west + outline.east) / 2 - centerLng)) <=
        halfDegrees + (outline.east - outline.west) / 2;
    const widthKm =
      (width / projection.scale()) * EARTH_RADIUS_KM * Math.cos((centerLat * Math.PI) / 180);
    const shown = widthKm < MAX_PROVINCE_KM ? [...close, ...wide] : wide;
    return shown.filter(isInView).flatMap(({ points }) => clip(points, projection, width, height));
  };
}

/** The runs of points in the picture, each with one more point beyond the edge. */
function clip(points: Point[], projection: GeoProjection, width: number, height: number) {
  const sideOf = (point: Point) => {
    const [x, y] = projection(point)!;
    return (x < 0 ? 1 : x > width ? 2 : 0) | (y < 0 ? 4 : y > height ? 8 : 0);
  };
  const runs: Point[][] = [];
  let isDrawing = false;
  let last = sideOf(points[0]);
  for (let i = 1; i < points.length; i++) {
    const side = sideOf(points[i]);
    // Both ends beyond the same edge, so nothing of the piece is in the picture.
    const isOutside = (last & side) !== 0;
    last = side;
    if (isOutside) {
      isDrawing = false;
      continue;
    }
    if (!isDrawing) runs.push([points[i - 1]]);
    isDrawing = true;
    runs[runs.length - 1].push(points[i]);
  }
  return runs;
}

let loading: Promise<Outlines> | null = null;

/** Reads the map files of the app on first use. A failed download may work the next time. */
export function loadOutlines(): Promise<Outlines> {
  loading ??= Promise.all(['coastline', 'boundaries', 'provinces'].map(fetchLines)).then(
    ([coastline, boundaries, provinces]) =>
      createOutlines([...coastline, ...boundaries], provinces),
  );
  loading.catch(() => (loading = null));
  return loading;
}

import type { Vec3 } from '@/domain/geo';
import { type Square, unitAt } from './cell-pack';

/**
 * A kind appears below these widths of visible ground: `notable` for places with a page in Wikipedia
 * or Wikidata, `other` for the rest. A lower `rank` gets space first. The names are the ones in
 * scripts/build-places.mjs.
 */
export const POI_KINDS = {
  airport: { notableKm: 60, otherKm: 20, rank: 0 },
  station: { notableKm: 24, otherKm: 12, rank: 1 },
  sight: { notableKm: 40, otherKm: 8, rank: 1 },
  peak: { notableKm: 40, otherKm: 10, rank: 1 },
  water: { notableKm: 40, otherKm: 12, rank: 1 },
  park: { notableKm: 40, otherKm: 8, rank: 1 },
  mall: { notableKm: 15, otherKm: 6, rank: 1 },
  hospital: { notableKm: 15, otherKm: 6, rank: 2 },
  bus: { notableKm: 15, otherKm: 6, rank: 2 },
  pier: { notableKm: 12, otherKm: 5, rank: 2 },
  university: { notableKm: 12, otherKm: 5, rank: 2 },
  temple: { notableKm: 12, otherKm: 4, rank: 2 },
  market: { notableKm: 10, otherKm: 4, rank: 2 },
  hotel: { notableKm: 5, otherKm: 2.5, rank: 3 },
  school: { notableKm: 4, otherKm: 2.5, rank: 3 },
  office: { notableKm: 4, otherKm: 2.5, rank: 3 },
  fuel: { notableKm: 4, otherKm: 2.5, rank: 3 },
  food: { notableKm: 4, otherKm: 2.5, rank: 3 },
  cafe: { notableKm: 4, otherKm: 2.5, rank: 3 },
  shop: { notableKm: 4, otherKm: 2.5, rank: 3 },
  pharmacy: { notableKm: 4, otherKm: 2.5, rank: 3 },
};
export type PoiKind = keyof typeof POI_KINDS;
/** No place shows when the view is wider than this. */
export const POI_MAX_SPAN_KM = Math.max(
  ...Object.values(POI_KINDS).map(({ notableKm }) => notableKm),
);

export type Poi = {
  name: string;
  kind: PoiKind;
  isNotable: boolean;
  unit: Vec3;
  /** The position in its cell. The build script shuffles the places, so this spreads the picks. */
  order: number;
};

type Row = [kind: PoiKind, isNotable: 0 | 1, x: number, y: number, name: string];

/** Expects the unzipped bytes of a cell. */
export function decodePois(bytes: Uint8Array, cell: Square): Poi[] {
  const rows = JSON.parse(new TextDecoder().decode(bytes)) as Row[];
  return rows.map(([kind, isNotable, x, y, name], order) => ({
    name,
    kind,
    isNotable: isNotable === 1,
    unit: unitAt(cell.x + x, cell.y + y),
    order,
  }));
}

/** The places that may show at this width of visible ground, the most important ones first. */
export function candidatesAt(cells: Poi[][], spanKm: number): Poi[] {
  const isVisible = ({ kind, isNotable }: Poi) =>
    spanKm < POI_KINDS[kind][isNotable ? 'notableKm' : 'otherKm'];
  const rankOf = ({ kind, isNotable }: Poi) => POI_KINDS[kind].rank - (isNotable ? 0.5 : 0);
  return cells
    .flatMap((cell) => cell.filter(isVisible))
    .sort((a, b) => rankOf(a) - rankOf(b) || a.order - b.order);
}

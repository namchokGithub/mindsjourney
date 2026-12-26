import type { Vec3 } from '@/domain/geo';

/** Layers appear below `maxSpanKm` and fade in as the camera comes closer. */
export const DETAIL_LAYERS = [
  { name: 'urban', maxSpanKm: 700 },
  { name: 'roads', maxSpanKm: 900 },
  { name: 'rivers', maxSpanKm: 1500 },
  { name: 'provinces', maxSpanKm: 2000 },
  { name: 'boundaries', maxSpanKm: 2000 },
  { name: 'coastline', maxSpanKm: 2000 },
] as const;

export type DetailLayerName = (typeof DETAIL_LAYERS)[number]['name'];

export const DETAIL_SPAN_KM = 2000;

/** `radius` is an angle in radians. */
export type DetailRequest = { id: number; center: Vec3; radius: number };
export type DetailResponse = { id: number; positions: Float32Array[] };

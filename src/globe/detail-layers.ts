import type { Vec3 } from '@/domain/geo';

/** Layers appear below `maxSpanKm` and fade in as the camera comes closer. */
export const DETAIL_LAYERS = [
  { name: 'urban', color: '#2c4570', opacity: 0.55, maxSpanKm: 700 },
  { name: 'roads', color: '#33476b', opacity: 0.75, maxSpanKm: 900 },
  { name: 'rivers', color: '#1e527f', opacity: 0.8, maxSpanKm: 1500 },
  { name: 'provinces', color: '#3c5179', opacity: 0.6, maxSpanKm: 2000 },
  { name: 'boundaries', color: '#5876ab', opacity: 0.9, maxSpanKm: 2000 },
  { name: 'coastline', color: '#5b83bd', opacity: 0.9, maxSpanKm: 2000 },
] as const;

export const DETAIL_SPAN_KM = 2000;

/** `radius` is an angle in radians. */
export type DetailRequest = { id: number; center: Vec3; radius: number };
export type DetailResponse = { id: number; positions: Float32Array[] };

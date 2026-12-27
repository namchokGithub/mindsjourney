import type { TransportMode } from '@/domain/types';

/** A long model needs more pixels than a person before its details show. */
const MODE_SCALE: Record<TransportMode, number> = {
  walking: 0.86,
  running: 0.86,
  cycling: 0.92,
  motorcycle: 0.94,
  car: 1,
  bus: 1.1,
  train: 1.24,
  subway: 1.16,
  tram: 1.12,
  ferry: 1.18,
  flight: 1.24,
  other: 0.7,
};

const [NEAR_KM, FAR_KM] = [40, 4000];
const [NEAR_PIXELS, FAR_PIXELS] = [36, 25];
const [MIN_PIXELS, MAX_PIXELS] = [20, 42];
/** In a window of this size or larger, a model has its full size. */
const FULL_WINDOW = 700;

/**
 * Half the length of a model on the screen. Close up there is room for details. From far away many
 * routes share the window, so a model covers less of it.
 */
export function vehiclePixels(mode: TransportMode, spanKm: number, windowPixels: number): number {
  const far = Math.log(spanKm / NEAR_KM) / Math.log(FAR_KM / NEAR_KM);
  const t = Math.min(1, Math.max(0, far));
  const size = NEAR_PIXELS + (FAR_PIXELS - NEAR_PIXELS) * t;
  const window = Math.min(1, Math.max(0.85, windowPixels / FULL_WINDOW));
  return Math.min(MAX_PIXELS, Math.max(MIN_PIXELS, size * window * MODE_SCALE[mode]));
}

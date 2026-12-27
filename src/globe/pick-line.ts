import { type Vec3, GLOBE_RADIUS } from '@/domain/geo';

/** How points in the scene map to pixels in the window. */
export type Projection = {
  /** Projection times view, in the column order of Three.js. */
  matrix: ArrayLike<number>;
  camera: Vec3;
  width: number;
  height: number;
};

/**
 * Finds the line nearest to a pixel. `positions` holds x, y, z of both ends of each line. Lines
 * behind the horizon do not count. Among equals the last one wins, because it is drawn on top.
 */
export function pickLine(
  positions: ArrayLike<number>,
  count: number,
  { matrix: m, camera: [cx, cy, cz], width, height }: Projection,
  x: number,
  y: number,
  maxPixels: number,
): { index: number; pixels: number } | null {
  let index = -1;
  let best = maxPixels * maxPixels;
  const end = [0, 0];
  const project = (at: number): boolean => {
    const [px, py, pz] = [positions[at], positions[at + 1], positions[at + 2]];
    if (px * cx + py * cy + pz * cz <= GLOBE_RADIUS * GLOBE_RADIUS) return false;
    const w = m[3] * px + m[7] * py + m[11] * pz + m[15];
    if (w <= 0) return false;
    end[0] = (((m[0] * px + m[4] * py + m[8] * pz + m[12]) / w + 1) / 2) * width - x;
    end[1] = ((1 - (m[1] * px + m[5] * py + m[9] * pz + m[13]) / w) / 2) * height - y;
    return true;
  };
  for (let i = 0; i < count; i++) {
    if (!project(i * 6)) continue;
    const [ax, ay] = end;
    if (!project(i * 6 + 3)) continue;
    const [dx, dy] = [end[0] - ax, end[1] - ay];
    const length = dx * dx + dy * dy;
    const t = length > 0 ? Math.min(1, Math.max(0, -(ax * dx + ay * dy) / length)) : 0;
    const distance = (ax + dx * t) ** 2 + (ay + dy * t) ** 2;
    if (distance <= best) [index, best] = [i, distance];
  }
  return index < 0 ? null : { index, pixels: Math.sqrt(best) };
}

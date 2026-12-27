import { type Camera, Frustum, Matrix4, Sphere, Vector3 } from 'three';
import { EARTH_RADIUS_KM, GLOBE_RADIUS, toLatLng } from '@/domain/geo';
import type { Shot } from './camera-model';
import { type CellPack, STEPS_PER_DEGREE, type Square, centerOf } from './cell-pack';

const KM_PER_DEGREE = (EARTH_RADIUS_KM * Math.PI) / 180;

export type CellInView = { key: string; column: number; row: number; square: Square };

/** The cell under the middle of the view. */
export function cellAt({ size }: CellPack, center: Shot['center']): [column: number, row: number] {
  const { lat, lng } = toLatLng(center);
  return [Math.floor((lng * STEPS_PER_DEGREE) / size), Math.floor((lat * STEPS_PER_DEGREE) / size)];
}

/** The cells of a pack that have data and touch the view. */
export function cellsInView(
  pack: CellPack,
  camera: Camera,
  { center, spanKm }: Shot,
  window: { width: number; height: number },
): CellInView[] {
  camera.updateMatrixWorld();
  const frustum = new Frustum().setFromProjectionMatrix(
    new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
  );
  const [middleColumn, middleRow] = cellAt(pack, center);
  const cellKm = (pack.size / STEPS_PER_DEGREE) * KM_PER_DEGREE;
  // No part of the view is further away than this, also when the camera leans back.
  const aspect = Math.max(window.width, window.height) / Math.min(window.width, window.height);
  const rows = Math.ceil((spanKm * aspect) / cellKm) + 1;
  const { lat } = toLatLng(center);
  const columns = Math.ceil(rows / Math.max(0.1, Math.cos((lat * Math.PI) / 180)));
  const sphere = new Sphere(
    new Vector3(),
    ((cellKm / 2) * Math.SQRT2 * GLOBE_RADIUS) / EARTH_RADIUS_KM,
  );
  const cells: CellInView[] = [];
  for (let column = middleColumn - columns; column <= middleColumn + columns; column++)
    for (let row = middleRow - rows; row <= middleRow + rows; row++) {
      if (!pack.has(column, row)) continue;
      const square = { x: column * pack.size, y: row * pack.size, size: pack.size };
      sphere.center.set(...centerOf(square));
      if (frustum.intersectsSphere(sphere))
        cells.push({ key: `${column} ${row}`, column, row, square });
    }
  return cells;
}

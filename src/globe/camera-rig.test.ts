import { PerspectiveCamera } from 'three';
import { expect, it } from 'vitest';
import { GLOBE_RADIUS, haversineKm, toLatLng, toUnit } from '@/domain/geo';
import { project, unproject } from './camera-rig';

it('finds the point of the globe under a pixel, also when panels move the center', () => {
  const [width, height] = [1440, 900];
  const camera = new PerspectiveCamera(45, width / height, 0.1, 1000);
  camera.position.set(...toUnit(10, 95)).multiplyScalar(GLOBE_RADIUS * 1.5);
  camera.lookAt(0, 0, 0);
  camera.setViewOffset(width, height, 150, 60, width, height);
  camera.updateMatrixWorld();
  for (const at of [
    { lat: 13.75, lng: 100.5 },
    { lat: -5, lng: 110 },
  ]) {
    const { x, y } = project(camera, toUnit(at.lat, at.lng), width, height)!;
    expect(haversineKm(toLatLng(unproject(camera, x, y, width, height)!), at)).toBeLessThan(0.001);
  }
  camera.position.multiplyScalar(4);
  camera.updateMatrixWorld();
  expect(unproject(camera, 5, 5, width, height)).toBeNull();
});

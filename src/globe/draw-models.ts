import { Mesh, OrthographicCamera, Scene, Vector3, WebGLRenderer } from 'three';
import { TRANSPORT_MODES, type TransportMode } from '@/domain/types';
import { makeVehicleMaterial } from './vehicle-material';
import { modelOf } from './vehicle-models';

/** Sharp at 40 pixels on a phone with three device pixels for each one. */
const PIXELS = 128;
/** From the front right and above, as on the globe. */
const TURN = (40 * Math.PI) / 180;
const VIEW_ANGLE = (55 * Math.PI) / 180;
const PAUSE_MS = 30;

const pause = () => new Promise((resolve) => setTimeout(resolve, PAUSE_MS));

/** Draws each model once, with a pause after each one, so that the page stays responsive. */
export async function drawModels(onPicture: (mode: TransportMode, url: string) => void) {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  const material = makeVehicleMaterial();
  try {
    renderer.setSize(PIXELS, PIXELS, false);
    const camera = new OrthographicCamera();
    camera.position.set(0, Math.cos(VIEW_ANGLE) * 10, Math.sin(VIEW_ANGLE) * 10);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    const scene = new Scene();
    const point = new Vector3();
    for (const mode of TRANSPORT_MODES) {
      // A copy, because the globe has its own renderer for the original.
      const shape = modelOf(mode).shape.clone().rotateY(TURN);
      const mesh = new Mesh(shape, material);
      let [left, right, bottom, top] = [Infinity, -Infinity, Infinity, -Infinity];
      const { position } = shape.attributes;
      for (let i = 0; i < position.count; i++) {
        point.fromBufferAttribute(position, i).applyMatrix4(camera.matrixWorldInverse);
        left = Math.min(left, point.x);
        right = Math.max(right, point.x);
        bottom = Math.min(bottom, point.y);
        top = Math.max(top, point.y);
      }
      const half = Math.max(right - left, top - bottom) * 0.51;
      const [x, y] = [(left + right) / 2, (bottom + top) / 2];
      Object.assign(camera, { left: x - half, right: x + half, bottom: y - half, top: y + half });
      camera.updateProjectionMatrix();
      scene.add(mesh);
      renderer.render(scene, camera);
      onPicture(mode, renderer.domElement.toDataURL());
      scene.remove(mesh);
      shape.dispose();
      await pause();
    }
  } finally {
    material.dispose();
    renderer.dispose();
    // A browser allows only a few contexts, and the globe needs its own.
    renderer.forceContextLoss();
  }
}

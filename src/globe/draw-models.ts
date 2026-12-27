import {
  type BufferGeometry,
  Mesh,
  OrthographicCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three';
import { TRANSPORT_MODES, type TransportMode } from '@/domain/types';
import { makeVehicleMaterial } from './vehicle-material';
import { modelOf } from './vehicle-models';
import { TURNS } from './model-pictures';

/** Sharp at 40 pixels on a phone with three device pixels for each one. */
const PIXELS = 128;
const RAD = Math.PI / 180;
/** `turn` is around the vertical axis, `tilt` is how far the camera leans down from the top. */
type Angle = { turn: number; tilt: number };
/** From the front right and above, as on the globe. */
const CORNER: Angle = { turn: 40 * RAD, tilt: 55 * RAD };
/** From the side, with the front to the right. */
const SIDE: Angle = { turn: 90 * RAD, tilt: 82 * RAD };
/** Seen from the side, people are tall and vehicles are long. This keeps people from towering. */
const MAX_SIDE_HEIGHT = 0.7;
/** One of the turned pictures, which are shown at about 32 pixels. */
const TURNED_PIXELS = 96;
const PAUSE_MS = 30;

const pause = () => new Promise((resolve) => setTimeout(resolve, PAUSE_MS));

function aim(camera: OrthographicCamera, tilt: number) {
  camera.position.set(0, Math.cos(tilt) * 10, Math.sin(tilt) * 10);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
}

/** Fits the shape into the square picture. From the side it stands on the lower edge. */
function frame(camera: OrthographicCamera, { attributes }: BufferGeometry, isSide: boolean) {
  const point = new Vector3();
  let [left, right, bottom, top] = [Infinity, -Infinity, Infinity, -Infinity];
  for (let i = 0; i < attributes.position.count; i++) {
    point.fromBufferAttribute(attributes.position, i).applyMatrix4(camera.matrixWorldInverse);
    left = Math.min(left, point.x);
    right = Math.max(right, point.x);
    bottom = Math.min(bottom, point.y);
    top = Math.max(top, point.y);
  }
  const height = (top - bottom) / (isSide ? MAX_SIDE_HEIGHT : 1);
  const half = Math.max(right - left, height) * 0.51;
  const [x, y] = [(left + right) / 2, isSide ? bottom + half * 0.98 : (bottom + top) / 2];
  Object.assign(camera, { left: x - half, right: x + half, bottom: y - half, top: y + half });
  camera.updateProjectionMatrix();
}

/** Draws each model once, with a pause after each one, so that the page stays responsive. */
export async function drawModels(
  onPictures: (mode: TransportMode, corner: string, side: string) => void,
  onTurned: (mode: TransportMode, strip: string) => void,
) {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  const material = makeVehicleMaterial();
  const camera = new OrthographicCamera();
  const scene = new Scene();
  const draw = (mode: TransportMode, angle: Angle) => {
    // A copy, because the globe has its own renderer for the original.
    const shape = modelOf(mode).shape.clone().rotateY(angle.turn);
    const mesh = new Mesh(shape, material);
    aim(camera, angle.tilt);
    frame(camera, shape, angle === SIDE);
    scene.add(mesh);
    renderer.render(scene, camera);
    scene.remove(mesh);
    shape.dispose();
    return renderer.domElement.toDataURL();
  };
  /** All directions next to each other in one picture. The first one goes right, then clockwise. */
  const drawTurned = (mode: TransportMode) => {
    const strip = document.createElement('canvas');
    strip.width = TURNED_PIXELS * TURNS;
    strip.height = TURNED_PIXELS;
    const context = strip.getContext('2d');
    const shape = modelOf(mode).shape.clone().center();
    shape.computeBoundingSphere();
    const half = shape.boundingSphere?.radius ?? 1;
    const mesh = new Mesh(shape, material);
    aim(camera, CORNER.tilt);
    Object.assign(camera, { left: -half, right: half, bottom: -half, top: half });
    camera.updateProjectionMatrix();
    scene.add(mesh);
    for (let i = 0; i < TURNS; i++) {
      const angle = (i / TURNS) * 2 * Math.PI;
      // The camera sees the ground at a slant, so the way down the picture is longer on the ground.
      mesh.rotation.y = Math.atan2(Math.cos(angle), Math.sin(angle) / Math.cos(CORNER.tilt));
      renderer.render(scene, camera);
      context?.drawImage(renderer.domElement, i * TURNED_PIXELS, 0);
    }
    scene.remove(mesh);
    shape.dispose();
    return strip.toDataURL();
  };
  try {
    renderer.setSize(PIXELS, PIXELS, false);
    for (const mode of TRANSPORT_MODES) {
      onPictures(mode, draw(mode, CORNER), draw(mode, SIDE));
      await pause();
    }
    renderer.setSize(TURNED_PIXELS, TURNED_PIXELS, false);
    for (const mode of TRANSPORT_MODES) {
      onTurned(mode, drawTurned(mode));
      await pause();
    }
  } finally {
    material.dispose();
    renderer.dispose();
    // A browser allows only a few contexts, and the globe needs its own.
    renderer.forceContextLoss();
  }
}

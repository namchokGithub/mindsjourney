/**
 * A page for work on the models, only in `pnpm dev`: /vehicle-preview.html. It shows all of them with
 * the light and the angle of the globe, large and at their real size. A drag turns them. The build
 * leaves it out.
 */
import { Group, Mesh, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { TRANSPORT_MODES } from '@/domain/types';
import { makeVehicleMaterial, makeVehicleShadow } from './vehicle-material';
import { modelOf } from './vehicle-models';
import { vehiclePixels } from './vehicle-size';

const GROUNDS = { dark: '#111c31', geo: '#56604a', satellite: '#3d4636', mono: '#1b1b1b' };
/** The angle that `vehicle.tsx` shows a model at. */
const VIEW_ANGLE = (55 * Math.PI) / 180;
const COLUMNS = 4;
const CELL = 300;

const query = new URLSearchParams(location.search);
let turn = Number(query.get('turn') ?? 40);
/** With a width of the map in kilometers, the models have the size that they have on the globe. */
const spanKm = Number(query.get('span') ?? 0);
const ground = Object.entries(GROUNDS).find(([name]) => name === query.get('ground'))?.[1];

const renderer = new WebGLRenderer({ antialias: true });
renderer.setPixelRatio(devicePixelRatio);
renderer.setClearColor(ground ?? GROUNDS.dark);
renderer.setScissorTest(true);
document.body.style.cssText = `margin:0;background:${ground ?? GROUNDS.dark}`;
document.body.append(renderer.domElement);

const camera = new PerspectiveCamera(20, 1, 0.1, 50);
const scene = new Scene();
const model = new Mesh(modelOf('car').shape, makeVehicleMaterial());
const shadow = makeVehicleShadow();
shadow.mesh.renderOrder = -1;
const group = new Group().add(shadow.mesh, model);
scene.add(group);

function draw() {
  const rows = Math.ceil(TRANSPORT_MODES.length / COLUMNS);
  renderer.setSize(COLUMNS * CELL, rows * CELL);
  TRANSPORT_MODES.forEach((mode, i) => {
    const { shape, footprint } = modelOf(mode);
    model.geometry = shape;
    shadow.fit(footprint);
    group.rotation.y = (turn * Math.PI) / 180;
    const pixels = spanKm > 0 ? vehiclePixels(mode, spanKm, 900) : CELL * 0.4;
    const distance = CELL / 2 / pixels / Math.tan((camera.fov * Math.PI) / 360);
    const middle = shape.boundingSphere?.center.y ?? 0;
    camera.position.set(0, Math.cos(VIEW_ANGLE) * distance, Math.sin(VIEW_ANGLE) * distance);
    camera.position.y += middle;
    camera.lookAt(0, middle, 0);
    const [x, y] = [(i % COLUMNS) * CELL, (rows - 1 - Math.floor(i / COLUMNS)) * CELL];
    renderer.setViewport(x, y, CELL, CELL);
    renderer.setScissor(x, y, CELL, CELL);
    renderer.render(scene, camera);
  });
}

addEventListener('pointermove', ({ buttons, movementX }) => {
  if (buttons === 0) return;
  turn += movementX / 2;
  draw();
});
draw();

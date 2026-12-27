import { useThree } from '@react-three/fiber';
import { type RefObject, useEffect, useMemo, useRef } from 'react';
import { Matrix4, Mesh, type PerspectiveCamera, Quaternion, ShaderMaterial, Vector3 } from 'three';
import { GLOBE_RADIUS } from '@/domain/geo';
import { usePlaybackStore } from '@/playback/store';
import type { JourneyView } from '@/view/types';
import { type VehicleState, vehicleAt } from '@/view/vehicle-at';
import { MODE_ICONS } from './mode-icons';
import { MODE_COLORS } from './palette';
import { useShotFrame } from './use-shot-frame';
import { modelOf } from './vehicle-models';
import { useVehicleStyleStore } from './vehicle-styles';

/** Half the length of a model on the screen, at every zoom. */
const MODEL_PIXELS = 30;
/**
 * The camera looks straight down at the whole globe, and a roof alone says little. So the models
 * lean back by this angle from the line of sight, as if the camera always looked from the side.
 */
const VIEW_ANGLE = (55 * Math.PI) / 180;
/** How fast a vehicle turns into a new direction. */
const TURN_RATE = 12;

/** The vehicle of the current frame, or null while the map shows the whole journey. */
function currentVehicle(view: JourneyView): VehicleState | null {
  const { status, seconds } = usePlaybackStore.getState();
  const showsAll = status === 'ended' || (status === 'paused' && seconds === 0);
  return showsAll ? null : vehicleAt(view, seconds);
}

const isBehindGlobe = (at: Vector3, camera: PerspectiveCamera) =>
  at.dot(camera.position) <= GLOBE_RADIUS * GLOBE_RADIUS;

const VERTEX = `
attribute vec3 tint;
varying vec3 vTint;
void main() {
  // The light stays at the upper left of the window, so a turn shows on the faces.
  float light = max(dot(normalize(normalMatrix * normal), normalize(vec3(-0.45, 0.8, 0.55))), 0.0);
  vTint = tint * (0.42 + 0.68 * light);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  // In front of the ground, which would cut through the leaning model. Its own faces keep their order.
  gl_Position.z = mix(-gl_Position.w, gl_Position.z, 0.1);
}`;

const FRAGMENT = `
varying vec3 vTint;
void main() {
  gl_FragColor = vec4(min(vTint, 1.0), 1.0);
  #include <colorspace_fragment>
}`;

function VehicleModel({ view }: { view: JourneyView }) {
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const height = useThree((state) => state.size.height);
  const invalidate = useThree((state) => state.invalidate);
  const mesh = useMemo(() => {
    const material = new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT });
    // Transparent objects draw last, and the routes are transparent.
    material.transparent = true;
    const mesh = new Mesh(modelOf('other'), material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 5;
    mesh.visible = false;
    return mesh;
  }, []);
  useEffect(() => () => mesh.material.dispose(), [mesh]);
  const reduceMotion = useRef(matchMedia('(prefers-reduced-motion: reduce)'));

  useShotFrame((_, delta) => {
    const vehicle = currentVehicle(view);
    const wasVisible = mesh.visible;
    mesh.visible = false;
    if (!vehicle) return;
    const at = new Vector3(...vehicle.position);
    if (isBehindGlobe(at, camera)) return;
    mesh.visible = true;
    mesh.geometry = modelOf(vehicle.mode);

    const up = at.clone().normalize();
    const toCamera = camera.position.clone().sub(at).normalize();
    const screenUp = new Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    screenUp.addScaledVector(toCamera, -screenUp.dot(toCamera)).normalize();
    const shownUp = toCamera
      .clone()
      .multiplyScalar(Math.cos(VIEW_ANGLE))
      .addScaledVector(screenUp, Math.sin(VIEW_ANGLE));

    const forward = vehicle.heading
      ? new Vector3(...vehicle.heading)
      : new Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
    forward.addScaledVector(up, -forward.dot(up)).normalize();
    forward.applyQuaternion(new Quaternion().setFromUnitVectors(up, shownUp));
    const goal = new Quaternion().setFromRotationMatrix(
      new Matrix4().makeBasis(new Vector3().crossVectors(shownUp, forward), shownUp, forward),
    );
    if (!wasVisible || reduceMotion.current.matches) mesh.quaternion.copy(goal);
    else {
      mesh.quaternion.slerp(goal, 1 - Math.exp(-Math.min(delta, 0.05) * TURN_RATE));
      if (mesh.quaternion.angleTo(goal) > 0.01) invalidate();
    }

    const depth = -at.clone().applyMatrix4(camera.matrixWorldInverse).z;
    const unitsPerPixel = (2 * Math.tan((camera.fov * Math.PI) / 360) * depth) / height;
    mesh.position.copy(at);
    mesh.scale.setScalar(MODEL_PIXELS * unitsPerPixel);
  });

  return <primitive object={mesh} />;
}

/** Moves the badge that `VehicleBadge` draws over the canvas. */
function BadgePlacer({
  view,
  badge,
}: {
  view: JourneyView;
  badge: RefObject<HTMLDivElement | null>;
}) {
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const size = useThree((state) => state.size);

  useShotFrame(() => {
    const element = badge.current;
    if (!element) return;
    const vehicle = currentVehicle(view);
    const at = vehicle && new Vector3(...vehicle.position);
    const isShown = at !== null && !isBehindGlobe(at, camera);
    element.style.visibility = isShown ? 'visible' : 'hidden';
    if (!isShown || !vehicle) return;
    const toPixels = (point: Vector3) => {
      const { x, y } = point.project(camera);
      return [((x + 1) / 2) * size.width, ((1 - y) / 2) * size.height];
    };
    // Far enough to have a direction in pixels, and close enough to stay on the curved ground.
    const step = at.distanceTo(camera.position) * 0.01;
    const ahead = at.clone().addScaledVector(new Vector3(...(vehicle.heading ?? [0, 0, 0])), step);
    const [x, y] = toPixels(at);
    const [nextX, nextY] = toPixels(ahead);
    element.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    element.style.setProperty('--turn', `${Math.atan2(nextY - y, nextX - x)}rad`);
    element.dataset.heading = vehicle.heading ? 'yes' : 'no';
  });

  return null;
}

/** What the canvas needs for the chosen style. The dot is part of the markers. */
export function Vehicle({
  view,
  badge,
}: {
  view: JourneyView;
  badge: RefObject<HTMLDivElement | null>;
}) {
  const style = useVehicleStyleStore((state) => state.name);
  if (style === 'model') return <VehicleModel view={view} />;
  if (style === 'icon') return <BadgePlacer view={view} badge={badge} />;
  return null;
}

/** The transport icon in a colored circle. It stays upright, and only its tip turns. */
export function VehicleBadge({
  view,
  ref,
}: {
  view: JourneyView;
  ref: RefObject<HTMLDivElement | null>;
}) {
  const isChosen = useVehicleStyleStore((state) => state.name === 'icon');
  // Changes with the leg and not with the frame, so React draws only then.
  const mode = usePlaybackStore(({ seconds }) =>
    isChosen ? (vehicleAt(view, seconds)?.mode ?? null) : null,
  );
  if (!mode) return null;
  const Icon = MODE_ICONS[mode];
  return (
    <div
      ref={ref}
      aria-hidden
      style={{ color: MODE_COLORS[mode], visibility: 'hidden' }}
      className="group pointer-events-none absolute top-0 left-0 size-0"
    >
      <span className="absolute -top-6 -left-6 size-12 rotate-(--turn) group-data-[heading=no]:hidden">
        <svg viewBox="0 0 48 48" className="size-full">
          <path d="M47 24 37 17v14z" fill="currentColor" stroke="var(--background)" />
        </svg>
      </span>
      <span className="absolute -top-4 -left-4 grid size-8 place-items-center rounded-full bg-current shadow-[0_0_0_2px_rgb(4_7_15/0.7),0_2px_8px_rgb(0_0_0/0.5)]">
        <Icon className="size-5 text-background" strokeWidth={2.25} />
      </span>
    </div>
  );
}

import { useThree } from '@react-three/fiber';
import { type RefObject, useEffect, useMemo, useRef } from 'react';
import {
  BufferGeometry,
  Group,
  Matrix4,
  Mesh,
  type PerspectiveCamera,
  Quaternion,
  Vector3,
} from 'three';
import { GLOBE_RADIUS } from '@/domain/geo';
import { usePlaybackStore } from '@/playback/store';
import type { JourneyView } from '@/view/types';
import { type VehicleState, vehicleAt } from '@/view/vehicle-at';
import { MODE_ICONS } from './mode-icons';
import { MODE_COLORS } from './palette';
import { covered } from './cluster-store';
import { useShotFrame } from './use-shot-frame';
import { makeVehicleMaterial, makeVehicleShadow } from './vehicle-material';
import { modelOf } from './vehicle-models';
import { vehiclePixels } from './vehicle-size';
import { useVehicleStyleStore } from './vehicle-styles';

const BUILD_PAUSE_MS = 60;
/**
 * The camera looks straight down at the whole globe, and a roof alone says little. So the models
 * lean back by this angle from the line of sight, as if the camera always looked from the side.
 */
const VIEW_ANGLE = (55 * Math.PI) / 180;
/** How fast a vehicle turns into a new direction. */
const TURN_RATE = 12;

/** The vehicle of the current frame. Before the start it waits there, and after the end it stays. */
const currentVehicle = (view: JourneyView): VehicleState | null =>
  vehicleAt(view, usePlaybackStore.getState().seconds);

/** The map shows the whole journey, and no part of it is the current one. */
function isAtRest(): boolean {
  const { status, seconds } = usePlaybackStore.getState();
  return status === 'ended' || (status === 'paused' && seconds === 0);
}

const isBehindGlobe = (at: Vector3, camera: PerspectiveCamera) =>
  at.dot(camera.position) <= GLOBE_RADIUS * GLOBE_RADIUS;

/** Built before the playback needs them, one at a time, so that no frame has to wait. */
function useReadyModels(view: JourneyView) {
  useEffect(() => {
    const modes = [
      ...new Set(view.items.flatMap((item) => (item.kind === 'leg' ? item.mode : []))),
    ];
    let timer = 0;
    const buildNext = () => {
      const mode = modes.pop();
      if (!mode) return;
      modelOf(mode);
      timer = window.setTimeout(buildNext, BUILD_PAUSE_MS);
    };
    timer = window.setTimeout(buildNext, BUILD_PAUSE_MS);
    return () => window.clearTimeout(timer);
  }, [view]);
}

/** Objects for the math of one frame, so that the playback creates none. */
const makeScratch = () => ({
  at: new Vector3(),
  up: new Vector3(),
  toCamera: new Vector3(),
  shownUp: new Vector3(),
  forward: new Vector3(),
  left: new Vector3(),
  lean: new Quaternion(),
  goal: new Quaternion(),
  basis: new Matrix4(),
});

function VehicleModel({ view }: { view: JourneyView }) {
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const size = useThree((state) => state.size);
  const invalidate = useThree((state) => state.invalidate);
  useReadyModels(view);
  const { group, mesh, shadow } = useMemo(() => {
    const mesh = new Mesh(new BufferGeometry(), makeVehicleMaterial());
    mesh.frustumCulled = false;
    mesh.renderOrder = 5;
    const shadow = makeVehicleShadow();
    shadow.mesh.renderOrder = 4.9;
    const group = new Group().add(shadow.mesh, mesh);
    group.visible = false;
    return { group, mesh, shadow };
  }, []);
  useEffect(
    () => () => {
      mesh.material.dispose();
      shadow.mesh.material.dispose();
      shadow.mesh.geometry.dispose();
      covered.pixels = 0;
    },
    [mesh, shadow],
  );
  const reduceMotion = useRef(matchMedia('(prefers-reduced-motion: reduce)'));
  const scratch = useRef(makeScratch());

  useShotFrame(({ spanKm }, delta) => {
    const vehicle = currentVehicle(view);
    const wasVisible = group.visible;
    group.visible = false;
    covered.pixels = 0;
    if (!vehicle || vehicle.isHidden) return;
    const { at, up, toCamera, shownUp, forward, left, lean, goal, basis } = scratch.current;
    at.set(...vehicle.position);
    if (isBehindGlobe(at, camera)) return;
    group.visible = true;
    const model = modelOf(vehicle.mode);
    mesh.geometry = model.shape;
    shadow.fit(model.footprint);

    up.copy(at).normalize();
    toCamera.copy(camera.position).sub(at).normalize();
    // First the up of the window, without its part along the line of sight.
    shownUp.set(0, 1, 0).applyQuaternion(camera.quaternion);
    shownUp.addScaledVector(toCamera, -shownUp.dot(toCamera)).normalize();
    shownUp.multiplyScalar(Math.sin(VIEW_ANGLE)).addScaledVector(toCamera, Math.cos(VIEW_ANGLE));

    if (vehicle.heading) forward.set(...vehicle.heading);
    else forward.set(1, 0, 0).applyQuaternion(camera.quaternion);
    forward.addScaledVector(up, -forward.dot(up)).normalize();
    forward.applyQuaternion(lean.setFromUnitVectors(up, shownUp));
    left.crossVectors(shownUp, forward);
    goal.setFromRotationMatrix(basis.makeBasis(left, shownUp, forward));
    if (!wasVisible || reduceMotion.current.matches) group.quaternion.copy(goal);
    else {
      group.quaternion.slerp(goal, 1 - Math.exp(-Math.min(delta, 0.05) * TURN_RATE));
      if (group.quaternion.angleTo(goal) > 0.01) invalidate();
    }

    group.position.copy(at);
    covered.at.copy(at);
    const depth = -at.applyMatrix4(camera.matrixWorldInverse).z;
    const unitsPerPixel = (2 * Math.tan((camera.fov * Math.PI) / 360) * depth) / size.height;
    const pixels = vehiclePixels(vehicle.mode, spanKm, Math.min(size.width, size.height));
    group.scale.setScalar(pixels * unitsPerPixel);
    covered.pixels = pixels * 0.7;
    // The numbers of the clusters may have had their turn in this frame already.
    if (!wasVisible) invalidate();
  });

  return <primitive object={group} />;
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
    const vehicle = isAtRest() ? null : currentVehicle(view);
    const at = vehicle && new Vector3(...vehicle.position);
    const isShown = at !== null && !vehicle?.isHidden && !isBehindGlobe(at, camera);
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

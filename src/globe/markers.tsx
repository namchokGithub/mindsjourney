import { useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  NormalBlending,
  Points,
  ShaderMaterial,
  type Vector3,
} from 'three';
import { type Vec3, GLOBE_RADIUS, toUnit } from '@/domain/geo';
import { usePreviewStore } from '@/playback/preview-store';
import { usePlaybackStore } from '@/playback/store';
import { locate } from '@/view/locate';
import { clusterPlaces } from '@/view/cluster-places';
import { useViewStore } from '@/view/store';
import type { JourneyView } from '@/view/types';
import { diameterOf, drawn, reachFor, stepOf } from './cluster-store';
import { isOverview, useMapLayerStore } from './map-layers';
import { CLUSTER_COLOR, PLACE_COLORS } from './palette';
import { useShotFrame } from './use-shot-frame';
import { useVehicleStyleStore } from './vehicle-styles';

const VERTEX = `
attribute float size;
attribute vec3 tint;
uniform float pixelRatio;
uniform float horizon;
varying vec3 vTint;
void main() {
  vTint = tint;
  // Places behind the globe move out of the window, because clusters have no depth test.
  if (horizon > 0.0 && dot(position, cameraPosition) <= horizon * horizon) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    return;
  }
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = size * pixelRatio;
}`;

/** A solid core inside a soft ring. */
const FRAGMENT = `
varying vec3 vTint;
uniform float core;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float dot = 1.0 - smoothstep(core - 0.08, core, d);
  float halo = (1.0 - smoothstep(core, 1.0, d)) * 0.35;
  float alpha = max(dot, halo);
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(vTint, alpha);
  #include <colorspace_fragment>
}`;

const RING_FRAGMENT = `
varying vec3 vTint;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float alpha = smoothstep(0.62, 0.7, d) * (1.0 - smoothstep(0.88, 0.96, d));
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(vTint, alpha);
  #include <colorspace_fragment>
}`;

function makePoints(count: number, core: number, isGlowing: boolean, fragmentShader = FRAGMENT) {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(count * 3), 3));
  geometry.setAttribute('tint', new BufferAttribute(new Float32Array(count * 3), 3));
  geometry.setAttribute('size', new BufferAttribute(new Float32Array(count), 1));
  const material = new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader,
    uniforms: { pixelRatio: { value: 1 }, core: { value: core }, horizon: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: isGlowing ? AdditiveBlending : NormalBlending,
  });
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  return points;
}

/** Full dots would cover the heat or the curves under them. */
const SMALL_DOT_SCALE = 0.45;

/** False for points behind the horizon. */
const isInFront = ([x, y, z]: Vec3, camera: Vector3) =>
  x * camera.x + y * camera.y + z * camera.z > GLOBE_RADIUS * GLOBE_RADIUS;

export function Markers({ view }: { view: JourneyView }) {
  const camera = useThree((state) => state.camera);
  const invalidate = useThree((state) => state.invalidate);
  const pixelRatio = useThree((state) => state.viewport.dpr);

  const windowPixels = useThree((state) => Math.min(state.size.width, state.size.height));
  const hasHead = useVehicleStyleStore((state) => state.name === 'dot');
  const hasSmallDots = useMapLayerStore((state) => isOverview(state.name));

  const shown = useMemo(() => view.places.filter(({ isHidden }) => !isHidden), [view]);
  const places = useMemo(() => {
    const points = makePoints(shown.length, 0.5, false);
    points.renderOrder = 4;
    return points;
  }, [shown]);

  const clusters = useMemo(() => {
    const points = makePoints(shown.length, 0.9, false);
    points.renderOrder = 4.1;
    // The ground in front of the middle would cut off the lower half of a large flat dot.
    points.material.depthTest = false;
    points.material.uniforms.horizon.value = GLOBE_RADIUS;
    return points;
  }, [shown]);

  /** What the buffers hold. Clusters change with the zoom, the playback and the selection. */
  const state = useRef('');
  useEffect(() => {
    state.current = '';
    return () => {
      drawn.clusters = [];
      drawn.waiting = [];
    };
  }, [view]);

  const arrange = (reached: number, spanKm: number, apartKey: string | null) => {
    const step = stepOf(spanKm);
    const next = [reached, hasSmallDots ? 0 : step, windowPixels, apartKey].join(' ');
    if (next === state.current) return;
    state.current = next;
    // The flow curves end at places, so those layers show each place.
    const reach = hasSmallDots ? 0 : reachFor(step, windowPixels);
    drawn.windowPixels = windowPixels;
    drawn.waiting = shown.slice(reached).map((place) => ({ place, members: [place] }));
    drawn.clusters = hasSmallDots
      ? shown.map((place) => ({ place, members: [place] }))
      : clusterPlaces(shown.slice(0, reached), reach, apartKey);
    const counts = [0, 0];
    for (const cluster of drawn.clusters) {
      const { place, members } = cluster;
      const isGroup = members.length > 1;
      const i = counts[Number(isGroup)]++;
      const { position, tint, size } = (isGroup ? clusters : places).geometry.attributes;
      position.array.set(
        toUnit(place.at.lat, place.at.lng).map((value) => value * GLOBE_RADIUS),
        i * 3,
      );
      new Color(isGroup ? CLUSTER_COLOR : PLACE_COLORS[place.kind]).toArray(tint.array, i * 3);
      size.array[i] = isGroup
        ? diameterOf(cluster) / 0.9
        : 9 + Math.min(12, Math.log2(place.visits + 1) * 2);
    }
    [places, clusters].forEach(({ geometry }, i) => {
      geometry.setDrawRange(0, counts[i]);
      for (const attribute of Object.values(geometry.attributes)) attribute.needsUpdate = true;
    });
  };

  const head = useMemo(() => {
    const points = makePoints(1, 0.28, true);
    points.geometry.attributes.tint.array.fill(1);
    points.geometry.attributes.size.array.fill(34);
    points.renderOrder = 5;
    return points;
  }, []);

  /** Shows where the pointed part of the scrubber is, without moving the camera. */
  const ring = useMemo(() => {
    const points = makePoints(1, 0, false, RING_FRAGMENT);
    points.geometry.attributes.tint.array.fill(1);
    points.geometry.attributes.size.array.fill(26);
    points.renderOrder = 6;
    // The curved ground would cut through the flat ring.
    points.material.depthTest = false;
    return points;
  }, []);

  useEffect(() => usePreviewStore.subscribe(() => invalidate()), [invalidate]);

  useEffect(
    () => () => {
      for (const { geometry, material } of [places, clusters]) {
        geometry.dispose();
        material.dispose();
      }
    },
    [places, clusters],
  );

  useShotFrame(({ spanKm }) => {
    const { status, seconds } = usePlaybackStore.getState();
    const showsAll = status === 'ended' || (status === 'paused' && seconds === 0);
    const at = showsAll ? null : locate(view, seconds);
    // These layers cover the whole range, so their places do not wait for the playback.
    const reached =
      at && !hasSmallDots ? shown.findIndex((place) => place.firstVisit > at.time) : -1;
    const { selection } = useViewStore.getState();
    arrange(
      reached < 0 ? shown.length : reached,
      spanKm,
      selection?.kind === 'place' ? selection.placeKey : null,
    );
    clusters.material.uniforms.pixelRatio.value = pixelRatio;
    places.material.uniforms.pixelRatio.value = pixelRatio * (hasSmallDots ? SMALL_DOT_SCALE : 1);
    head.material.uniforms.pixelRatio.value = pixelRatio;
    head.visible = hasHead && at !== null && !at.isHidden;
    const preview = usePreviewStore.getState().seconds;
    // During a drag both are at the same point, and the ring would cover the vehicle.
    const isOnVehicle = !hasHead && at !== null && preview === seconds;
    const pointed = preview === null || isOnVehicle ? null : locate(view, preview);
    ring.visible =
      pointed !== null && !pointed.isHidden && isInFront(pointed.position, camera.position);
    ring.material.uniforms.pixelRatio.value = pixelRatio;
    if (pointed) {
      ring.geometry.attributes.position.array.set(pointed.position);
      ring.geometry.attributes.position.needsUpdate = true;
    }
    if (at) {
      head.geometry.attributes.position.array.set(at.position);
      head.geometry.attributes.position.needsUpdate = true;
    }
  });

  return (
    <>
      <primitive object={places} />
      <primitive object={clusters} />
      <primitive object={head} />
      <primitive object={ring} />
    </>
  );
}

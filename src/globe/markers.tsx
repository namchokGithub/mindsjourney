import { useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  NormalBlending,
  Points,
  ShaderMaterial,
} from 'three';
import { GLOBE_RADIUS, toUnit } from '@/domain/geo';
import { usePlaybackStore } from '@/playback/store';
import { locate } from '@/view/locate';
import type { JourneyView } from '@/view/types';
import { PLACE_COLORS } from './palette';
import { useShotFrame } from './use-shot-frame';

const VERTEX = `
attribute float size;
attribute vec3 tint;
uniform float pixelRatio;
varying vec3 vTint;
void main() {
  vTint = tint;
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

function makePoints(count: number, core: number, isGlowing: boolean) {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(count * 3), 3));
  geometry.setAttribute('tint', new BufferAttribute(new Float32Array(count * 3), 3));
  geometry.setAttribute('size', new BufferAttribute(new Float32Array(count), 1));
  const material = new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: { pixelRatio: { value: 1 }, core: { value: core } },
    transparent: true,
    depthWrite: false,
    blending: isGlowing ? AdditiveBlending : NormalBlending,
  });
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  return points;
}

export function Markers({ view }: { view: JourneyView }) {
  const pixelRatio = useThree((state) => state.viewport.dpr);

  const places = useMemo(() => {
    const points = makePoints(view.places.length, 0.5, false);
    const { position, tint, size } = points.geometry.attributes;
    view.places.forEach((place, i) => {
      position.array.set(
        toUnit(place.at.lat, place.at.lng).map((value) => value * GLOBE_RADIUS),
        i * 3,
      );
      new Color(PLACE_COLORS[place.kind]).toArray(tint.array, i * 3);
      size.array[i] = 9 + Math.min(12, Math.log2(place.visits + 1) * 2);
    });
    points.renderOrder = 4;
    return points;
  }, [view]);

  const head = useMemo(() => {
    const points = makePoints(1, 0.28, true);
    points.geometry.attributes.tint.array.fill(1);
    points.geometry.attributes.size.array.fill(34);
    points.renderOrder = 5;
    return points;
  }, []);

  useEffect(
    () => () => {
      places.geometry.dispose();
      places.material.dispose();
    },
    [places],
  );

  useShotFrame(() => {
    const { status, seconds } = usePlaybackStore.getState();
    const showsAll = status === 'ended' || (status === 'paused' && seconds === 0);
    const at = showsAll ? null : locate(view, seconds);
    const reached = at ? view.places.findIndex((place) => place.firstVisit > at.time) : -1;
    places.geometry.setDrawRange(0, reached < 0 ? view.places.length : reached);
    places.material.uniforms.pixelRatio.value = pixelRatio;
    head.material.uniforms.pixelRatio.value = pixelRatio;
    head.visible = at !== null;
    if (at) {
      head.geometry.attributes.position.array.set(at.position);
      head.geometry.attributes.position.needsUpdate = true;
    }
  });

  return (
    <>
      <primitive object={places} />
      <primitive object={head} />
    </>
  );
}

import { useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import {
  Color,
  CustomBlending,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  MaxEquation,
  Mesh,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  WebGLRenderTarget,
} from 'three';
import { EARTH_RADIUS_KM, GLOBE_RADIUS } from '@/domain/geo';
import { usePlaybackStore } from '@/playback/store';
import { EXPLORED_RADIUS_KM } from '@/view/build-explored';
import { locate } from '@/view/locate';
import type { JourneyView } from '@/view/types';
import { renderOffscreen } from './offscreen';
import { FOG_COLORS } from './palette';
import { useShotFrame } from './use-shot-frame';

const KM = GLOBE_RADIUS / EARTH_RADIUS_KM;
/**
 * Keeps explored ground visible when 500 m is less than a pixel. A larger reach gets more, so that
 * long stays stand out from far away too.
 */
const MIN_RADIUS_PIXELS = 6;

/** One quad per line, wide enough for a round brush that moves from one end to the other. */
const BRUSH_VERTEX = `
attribute vec3 from;
attribute vec3 to;
attribute vec2 times;
attribute vec2 radiiKm;
uniform float now;
uniform vec2 viewport;
varying vec2 vAt;
varying float vLength;
varying float vRadius;
void main() {
  float span = times.y - times.x;
  float played = span > 0.0 ? clamp((now - times.x) / span, 0.0, 1.0) : 1.0;
  vec3 tip = mix(from, to, played);
  bool isHidden = now < times.x || (dot(from, cameraPosition) < dot(from, from)
    && dot(tip, cameraPosition) < dot(tip, tip));
  vec4 a = projectionMatrix * modelViewMatrix * vec4(from, 1.0);
  vec4 b = projectionMatrix * modelViewMatrix * vec4(tip, 1.0);
  // Cut the part behind the camera, where the projection turns around.
  float near = 0.001;
  if (isHidden || (a.w < near && b.w < near)) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  if (a.w < near) a = mix(a, b, (near - a.w) / (b.w - a.w));
  if (b.w < near) b = mix(b, a, (near - b.w) / (a.w - b.w));

  vec2 start = a.xy / a.w * viewport * 0.5;
  vec2 end = b.xy / b.w * viewport * 0.5;
  float scale = projectionMatrix[1][1] * viewport.y * 0.5 / min(a.w, b.w);
  float km = mix(radiiKm.x, radiiKm.y, played);
  float least = ${MIN_RADIUS_PIXELS.toFixed(1)} * sqrt(km / ${EXPLORED_RADIUS_KM.toFixed(1)});
  vRadius = max(least, km * ${KM.toFixed(6)} * scale);
  vLength = distance(start, end);
  vec2 along = vLength > 0.001 ? (end - start) / vLength : vec2(1.0, 0.0);
  vec2 across = vec2(-along.y, along.x);
  vAt = vec2(position.x < 0.0 ? -vRadius : vLength + vRadius, position.y * 2.0 * vRadius);
  vec2 pixel = start + along * vAt.x + across * vAt.y;
  gl_Position = vec4(pixel / viewport * 2.0, 0.0, 1.0);
}`;

const BRUSH_FRAGMENT = `
varying vec2 vAt;
varying float vLength;
varying float vRadius;
void main() {
  float away = length(vec2(vAt.x - clamp(vAt.x, 0.0, vLength), vAt.y)) / vRadius;
  gl_FragColor = vec4(1.0 - smoothstep(0.55, 1.0, away));
}`;

const FOG_VERTEX = `
void main() {
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

/** Dark over unknown ground, clear over explored ground, with a lit edge between them. */
const FOG_FRAGMENT = `
uniform sampler2D explored;
uniform vec2 pixels;
uniform vec3 fog;
uniform vec3 edge;
void main() {
  float seen = texture2D(explored, gl_FragCoord.xy / pixels).r;
  float rim = 4.0 * seen * (1.0 - seen);
  gl_FragColor = vec4(mix(fog, edge, rim * 0.6), mix(0.7, 0.0, seen) + rim * 0.12);
  #include <colorspace_fragment>
}`;

/** Paints the explored ground off screen, then covers the rest of the globe. */
function buildFog({ explored }: JourneyView) {
  const plane = new PlaneGeometry();
  const geometry = new InstancedBufferGeometry();
  geometry.index = plane.index;
  geometry.setAttribute('position', plane.attributes.position);
  geometry.instanceCount = explored.starts.length;
  const ends = new InstancedInterleavedBuffer(explored.positions, 6);
  geometry.setAttribute('from', new InterleavedBufferAttribute(ends, 3, 0));
  geometry.setAttribute('to', new InterleavedBufferAttribute(ends, 3, 3));
  geometry.setAttribute('radiiKm', new InstancedBufferAttribute(explored.radiiKm, 2));
  // Seconds from the first record, because epoch times do not fit in 32-bit floats.
  const origin = explored.starts.reduce((min, start) => Math.min(min, start), Infinity);
  const times = new Float32Array(explored.starts.length * 2);
  explored.starts.forEach((start, i) => {
    times[i * 2] = (start - origin) / 1000;
    times[i * 2 + 1] = (explored.ends[i] - origin) / 1000;
  });
  geometry.setAttribute('times', new InstancedBufferAttribute(times, 2));

  const target = new WebGLRenderTarget(1, 1, { depthBuffer: false });
  const brush = new Mesh(
    geometry,
    new ShaderMaterial({
      vertexShader: BRUSH_VERTEX,
      fragmentShader: BRUSH_FRAGMENT,
      uniforms: { now: { value: 0 }, viewport: { value: [1, 1] } },
      // Overlapping lines must not add up, or their soft edges would turn hard.
      blending: CustomBlending,
      blendEquation: MaxEquation,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    }),
  );
  brush.frustumCulled = false;
  const scene = new Scene();
  scene.add(brush);

  const cover = new Mesh(
    new SphereGeometry(GLOBE_RADIUS, 180, 90),
    new ShaderMaterial({
      vertexShader: FOG_VERTEX,
      fragmentShader: FOG_FRAGMENT,
      uniforms: {
        explored: { value: target.texture },
        pixels: { value: [1, 1] },
        fog: { value: new Color(FOG_COLORS.fog) },
        edge: { value: new Color(FOG_COLORS.edge) },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
    }),
  );
  cover.frustumCulled = false;
  // Above the map and below the routes.
  cover.renderOrder = 2.5;

  const dispose = () => {
    plane.dispose();
    for (const mesh of [brush, cover]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    target.dispose();
  };
  return { origin, scene, brush, cover, target, dispose };
}

/** Hides the ground that the user has not been to. Playback clears the fog along the way. */
export function Fog({ view }: { view: JourneyView }) {
  const { gl, camera, invalidate } = useThree();
  const size = useThree((state) => state.size);
  const fog = useMemo(() => buildFog(view), [view]);

  useEffect(() => {
    invalidate();
    return fog.dispose;
  }, [fog, invalidate]);

  useShotFrame(() => {
    const { origin, scene, brush, cover, target } = fog;
    const { status, seconds } = usePlaybackStore.getState();
    const showsAll = status === 'ended' || (status === 'paused' && seconds === 0);
    const at = showsAll ? null : locate(view, seconds);
    brush.material.uniforms.now.value = at ? (at.time - origin) / 1000 : 1e12;
    brush.material.uniforms.viewport.value = [size.width, size.height];
    target.setSize(Math.round(size.width), Math.round(size.height));
    cover.material.uniforms.pixels.value = [gl.domElement.width, gl.domElement.height];
    renderOffscreen(gl, scene, camera, target);
  });

  return <primitive object={fog.cover} />;
}

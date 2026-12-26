import { useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import {
  AdditiveBlending,
  Color,
  HalfFloatType,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  WebGLRenderTarget,
} from 'three';
import { GLOBE_RADIUS, toUnit } from '@/domain/geo';
import type { JourneyView } from '@/view/types';
import { HEAT_COLORS } from './palette';
import { useShotFrame } from './use-shot-frame';

const HOUR_MS = 3_600_000;
/** Blur of one place in CSS pixels. Places closer than this melt together at the current zoom. */
const SIGMA_PIXELS = 12;

/** One quad per place, large enough that the blur fades out before the edge. */
const PLACE_VERTEX = `
attribute vec3 center;
attribute float hours;
uniform vec2 viewport;
varying vec2 vOffset;
varying float vHours;
void main() {
  vHours = hours;
  float reach = ${SIGMA_PIXELS.toFixed(1)} * sqrt(2.0 * log(1.0 + 50.0 * hours));
  vOffset = position.xy * 2.0 * reach;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(center, 1.0);
  gl_Position.xy += vOffset * 2.0 / viewport * gl_Position.w;
  bool isBehindHorizon = dot(center, cameraPosition) < dot(center, center);
  if (isBehindHorizon) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

const PLACE_FRAGMENT = `
varying vec2 vOffset;
varying float vHours;
void main() {
  float spread = dot(vOffset, vOffset) / ${(2 * SIGMA_PIXELS ** 2).toFixed(1)};
  gl_FragColor = vec4(vHours * exp(-spread), 0.0, 0.0, 1.0);
}`;

const SCREEN_VERTEX = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy * 2.0, 0.0, 1.0);
}`;

/** Logarithmic, because home would otherwise make all other places invisible. */
const SCREEN_FRAGMENT = `
uniform sampler2D hours;
uniform float maxHours;
uniform vec3 colors[${HEAT_COLORS.length}];
varying vec2 vUv;
void main() {
  float share = min(1.0, log(1.0 + texture2D(hours, vUv).r) / log(1.0 + maxHours));
  float at = share * ${(HEAT_COLORS.length - 1).toFixed(1)};
  vec3 color = colors[0];
  for (int i = 1; i < ${HEAT_COLORS.length}; i++)
    color = mix(color, colors[i], clamp(at - float(i - 1), 0.0, 1.0));
  gl_FragColor = vec4(color, 0.85 * smoothstep(0.0, 0.3, share));
  #include <colorspace_fragment>
}`;

/** Adds up the hours of all places off screen, then colors the sum over the ground. */
function buildHeat(view: JourneyView) {
  const geometry = new InstancedBufferGeometry();
  const plane = new PlaneGeometry();
  geometry.index = plane.index;
  geometry.setAttribute('position', plane.attributes.position);
  geometry.instanceCount = view.places.length;
  const centers = view.places.flatMap(({ at }) =>
    toUnit(at.lat, at.lng).map((value) => value * GLOBE_RADIUS),
  );
  const hours = view.places.map(({ milliseconds }) => milliseconds / HOUR_MS);
  geometry.setAttribute('center', new InstancedBufferAttribute(new Float32Array(centers), 3));
  geometry.setAttribute('hours', new InstancedBufferAttribute(new Float32Array(hours), 1));

  const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false });
  const places = new Mesh(
    geometry,
    new ShaderMaterial({
      vertexShader: PLACE_VERTEX,
      fragmentShader: PLACE_FRAGMENT,
      uniforms: { viewport: { value: [1, 1] } },
      blending: AdditiveBlending,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    }),
  );
  places.frustumCulled = false;
  const scene = new Scene();
  scene.add(places);

  const screen = new Mesh(
    plane,
    new ShaderMaterial({
      vertexShader: SCREEN_VERTEX,
      fragmentShader: SCREEN_FRAGMENT,
      uniforms: {
        hours: { value: target.texture },
        maxHours: { value: Math.max(view.maxPlaceMilliseconds / HOUR_MS, 0.01) },
        colors: { value: HEAT_COLORS.map((color) => new Color(color)) },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
    }),
  );
  screen.frustumCulled = false;
  // Above the map and below the routes.
  screen.renderOrder = 2.5;

  const dispose = () => {
    for (const mesh of [places, screen]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    target.dispose();
  };
  return { scene, places, screen, target, dispose };
}

/** Time spent at places in the whole date range. Playback does not change it. */
export function Heatmap({ view }: { view: JourneyView }) {
  const { gl, camera, invalidate } = useThree();
  const size = useThree((state) => state.size);
  const heat = useMemo(() => buildHeat(view), [view]);

  useEffect(() => {
    invalidate();
    return heat.dispose;
  }, [heat, invalidate]);

  useShotFrame(() => {
    const { scene, places, target } = heat;
    // The blur has no fine detail, so one pixel per CSS pixel is enough on every screen.
    target.setSize(Math.round(size.width), Math.round(size.height));
    places.material.uniforms.viewport.value = [size.width, size.height];
    const clearColor = gl.getClearColor(new Color());
    const clearAlpha = gl.getClearAlpha();
    gl.setClearColor(0x000000, 0);
    gl.setRenderTarget(target);
    gl.render(scene, camera);
    gl.setRenderTarget(null);
    gl.setClearColor(clearColor, clearAlpha);
  });

  return <primitive object={heat.screen} />;
}

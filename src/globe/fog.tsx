import { useThree } from '@react-three/fiber';
import { type RefObject, useEffect, useMemo, useRef } from 'react';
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
import { useMapStyle } from './map-styles';
import { FOG_COLOR } from './palette';
import { useShotFrame } from './use-shot-frame';

/** See `index.css`. */
const FOGGED = 'globe-fogged';
const KM = GLOBE_RADIUS / EARTH_RADIUS_KM;
/**
 * Keeps explored ground visible when 500 m is less than a pixel. A larger reach gets more, so that
 * long stays stand out from far away too.
 */
const MIN_RADIUS_PIXELS = 6;

/**
 * Width of the soft border. The same at every zoom, so that it never looks like a glow. Thin brushes
 * get less, or nothing but border would be left of them.
 */
const EDGE_PIXELS = 12;
const MIN_EDGE_PIXELS = 3;
/** Length of the waves in the border, and how far they reach at a wide brush. */
const WAVE_PIXELS = 90;
const WAVE_HEIGHT_PIXELS = 44;
const WIDE_BRUSH_PIXELS = 150;
/** Distance to the border that the brush can store. More than the waves and the border need. */
const BAND_PIXELS = 60;
/** Names in the fog get darker a moment after the map moved. */
const NAMES_DELAY_MS = 200;

/** One quad per line, wide enough for a round brush that moves from one end to the other. */
const BRUSH_VERTEX = `
attribute vec3 from;
attribute vec3 to;
attribute vec2 times;
attribute vec2 radiiKm;
uniform float now;
uniform vec2 viewport;
uniform float band;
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
  float reach = vRadius + band;
  vAt = vec2(position.x < 0.0 ? -reach : vLength + reach, position.y * 2.0 * reach);
  vec2 pixel = start + along * vAt.x + across * vAt.y;
  gl_Position = vec4(pixel / viewport * 2.0, 0.0, 1.0);
}`;

/**
 * Red is the distance to the border in pixels, from outside to inside, where one half is the border
 * itself. Green is the width of the brush, for the size of the waves. Blue is the middle of the
 * brush, which stays clear, so that waves never cut a thin road.
 */
const BRUSH_FRAGMENT = `
uniform float band;
varying vec2 vAt;
varying float vLength;
varying float vRadius;
void main() {
  float away = length(vec2(vAt.x - clamp(vAt.x, 0.0, vLength), vAt.y));
  float inside = clamp(0.5 + (vRadius - away) / (2.0 * band), 0.0, 1.0);
  if (inside <= 0.0) discard;
  gl_FragColor = vec4(
    inside,
    min(1.0, vRadius / ${WIDE_BRUSH_PIXELS.toFixed(1)}),
    1.0 - smoothstep(0.45, 0.7, away / vRadius),
    1.0
  );
}`;

const FOG_VERTEX = `
varying vec3 vGround;
void main() {
  vGround = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

/**
 * Dark over unknown ground and nothing at all over explored ground. The border between them is
 * uneven, because round shapes look like the reach of a radio mast. The waves stay on the ground when
 * the map moves, and keep about the same size on the screen when it zooms.
 */
const FOG_FRAGMENT = `
uniform sampler2D explored;
uniform vec2 pixels;
uniform vec3 fog;
uniform float darkness;
uniform float band;
uniform float unitsPerPixel;
varying vec3 vGround;

float hash(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
float noise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec2 o = vec2(0.0, 1.0);
  return mix(
    mix(mix(hash(i), hash(i + o.yxx), f.x), mix(hash(i + o.xyx), hash(i + o.yyx), f.x), f.y),
    mix(mix(hash(i + o.xxy), hash(i + o.yxy), f.x), mix(hash(i + o.xyy), hash(i + 1.0), f.x), f.y),
    f.z);
}
float waves(vec3 p) {
  return (noise(p) + 0.5 * noise(p * 2.03 + 7.1) + 0.25 * noise(p * 4.1 + 3.7)) / 0.875 - 1.0;
}

void main() {
  vec3 seen = texture2D(explored, gl_FragCoord.xy / pixels).rgb;
  float inside = (seen.r - 0.5) * 2.0 * band;
  float clear = 0.0;
  if (seen.r > 0.0) {
    float level = -log2(unitsPerPixel * ${WAVE_PIXELS.toFixed(1)});
    float size = exp2(floor(level));
    float wave = mix(waves(vGround * size), waves(vGround * size * 2.0), fract(level));
    inside += wave * seen.g * ${WAVE_HEIGHT_PIXELS.toFixed(1)};
    float edge = clamp(seen.g * ${(WIDE_BRUSH_PIXELS / 3).toFixed(1)}, ${MIN_EDGE_PIXELS.toFixed(1)}, ${EDGE_PIXELS.toFixed(1)});
    clear = max(smoothstep(-0.5, 0.5, inside / edge), seen.b);
  }
  gl_FragColor = vec4(fog, darkness * (1.0 - clear));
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
      uniforms: {
        now: { value: 0 },
        viewport: { value: [1, 1] },
        band: { value: BAND_PIXELS },
      },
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
        fog: { value: new Color(FOG_COLOR) },
        darkness: { value: 0 },
        band: { value: BAND_PIXELS },
        unitsPerPixel: { value: 1 },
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
export function Fog({
  view,
  names,
}: {
  view: JourneyView;
  /** Holds the names of cities, streets, and places above the globe. */
  names: RefObject<HTMLDivElement | null>;
}) {
  const { gl, camera, invalidate } = useThree();
  const size = useThree((state) => state.size);
  const fog = useMemo(() => buildFog(view), [view]);

  const { fog: darkness } = useMapStyle();

  useEffect(() => {
    invalidate();
    return fog.dispose;
  }, [fog, invalidate]);
  useEffect(() => {
    fog.cover.material.uniforms.darkness.value = darkness;
    invalidate();
  }, [fog, darkness, invalidate]);

  const namesTimer = useRef(0);
  useEffect(() => {
    const container = names.current;
    return () => {
      window.clearTimeout(namesTimer.current);
      namesTimer.current = 0;
      for (const name of container?.children ?? []) name.classList.remove(FOGGED);
    };
  }, [fog, names]);
  /** The names are not part of the picture, so the fog cannot cover them. */
  const dimNames = async () => {
    const { target } = fog;
    const { width, height } = target;
    const pixels = new Uint8Array(width * height * 4);
    const timer = namesTimer.current;
    await gl.readRenderTargetPixelsAsync(target, 0, 0, width, height, pixels);
    // The layer can be gone by now.
    if (namesTimer.current !== timer) return;
    namesTimer.current = 0;
    const spots = [...(names.current?.children ?? [])].map((name) => {
      const box = name.getBoundingClientRect();
      // A street name is centered on its street. The others start at their dot.
      const x = name.classList.contains('globe-street') ? box.x + box.width / 2 : box.x + 4;
      return { name, x: Math.round(x), y: Math.round(height - box.y - box.height / 2) };
    });
    for (const { name, x, y } of spots) {
      const isInside = x >= 0 && x < width && y >= 0 && y < height;
      name.classList.toggle(FOGGED, isInside && pixels[(y * width + x) * 4] < 128);
    }
  };

  useShotFrame(({ spanKm }) => {
    const { origin, scene, brush, cover, target } = fog;
    const { status, seconds } = usePlaybackStore.getState();
    const showsAll = status === 'ended' || (status === 'paused' && seconds === 0);
    const at = showsAll ? null : locate(view, seconds);
    brush.material.uniforms.now.value = at ? (at.time - origin) / 1000 : 1e12;
    brush.material.uniforms.viewport.value = [size.width, size.height];
    target.setSize(Math.round(size.width), Math.round(size.height));
    cover.material.uniforms.pixels.value = [gl.domElement.width, gl.domElement.height];
    cover.material.uniforms.unitsPerPixel.value = (spanKm * KM) / Math.min(size.width, size.height);
    renderOffscreen(gl, scene, camera, target);
    if (!namesTimer.current)
      namesTimer.current = window.setTimeout(
        () => void dimNames().catch(() => (namesTimer.current = 0)),
        NAMES_DELAY_MS,
      );
  });

  return <primitive object={fog.cover} />;
}

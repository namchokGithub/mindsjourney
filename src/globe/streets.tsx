import { useThree } from '@react-three/fiber';
import { type RefObject, useEffect, useMemo } from 'react';
import {
  Color,
  Frustum,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  Matrix4,
  Mesh,
  type PerspectiveCamera,
  PlaneGeometry,
  ShaderMaterial,
  Sphere,
  Vector2,
  Vector3,
} from 'three';
import { EARTH_RADIUS_KM, GLOBE_RADIUS, toLatLng } from '@/domain/geo';
import { useMapStyle } from './map-styles';
import { startPacks, usePackStore } from './pack-store';
import {
  STREET_LEVELS,
  type StreetCell,
  type StreetLines,
  type StreetName,
  centerOf,
  readStreetPack,
} from './street-cells';
import { StreetNames } from './street-names';
import { streetCover } from './street-store';
import type { StreetRequest, StreetResponse } from './streets.worker';
import { useShotFrame } from './use-shot-frame';

/** Each level appears below this width of visible ground. */
const MAX_SPAN_KM = [120, 90, 60, 32, 12, 5];
const TIER_SPAN_KM = { main: MAX_SPAN_KM[0], local: MAX_SPAN_KM[4] };
/** Width in pixels when a level appears, and at 2 km of visible ground. */
const FAR_WIDTHS = [1.6, 1.3, 1.1, 1, 0.8, 0.7];
const NEAR_WIDTHS = [6, 5, 4.2, 3.4, 2.4, 1.6];
const NEAR_SPAN_KM = 2;
/** The coarse roads of the whole world fade out between these widths, inside the area with streets. */
const COVER_SPAN_KM = [30, 60];
/** Cells outside the view stay until there are more than this, so that going back is instant. */
const MAX_CELLS = 220;

/** One quad per segment. Round ends close the gaps between segments. */
const VERTEX = `
attribute vec3 from;
attribute vec3 to;
attribute float level;
uniform vec2 viewport;
uniform float widths[${STREET_LEVELS}];
uniform float alphas[${STREET_LEVELS}];
uniform vec3 large;
uniform vec3 small;
varying vec2 vAt;
varying float vLength;
varying float vRadius;
varying vec4 vColor;
void main() {
  int index = int(level + 0.5);
  float alpha = alphas[index];
  vec4 a = projectionMatrix * modelViewMatrix * vec4(from, 1.0);
  vec4 b = projectionMatrix * modelViewMatrix * vec4(to, 1.0);
  float near = 0.0001;
  if (alpha <= 0.0 || (a.w < near && b.w < near)) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  if (a.w < near) a = mix(a, b, (near - a.w) / (b.w - a.w));
  if (b.w < near) b = mix(b, a, (near - b.w) / (a.w - b.w));
  vec2 start = a.xy / a.w * viewport * 0.5;
  vec2 end = b.xy / b.w * viewport * 0.5;
  vRadius = widths[index] * 0.5;
  vLength = distance(start, end);
  // A line thinner than a pixel gets fainter instead.
  vColor = vec4(mix(large, small, level / ${(STREET_LEVELS - 1).toFixed(1)}), alpha);
  vec2 along = vLength > 0.001 ? (end - start) / vLength : vec2(1.0, 0.0);
  vec2 across = vec2(-along.y, along.x);
  float reach = vRadius + 1.0;
  vAt = vec2(position.x < 0.0 ? -reach : vLength + reach, position.y * 2.0 * reach);
  vec2 pixel = start + along * vAt.x + across * vAt.y;
  gl_Position = vec4(pixel / viewport * 2.0, 0.0, 1.0);
}`;

const FRAGMENT = `
varying vec2 vAt;
varying float vLength;
varying float vRadius;
varying vec4 vColor;
void main() {
  float away = length(vec2(vAt.x - clamp(vAt.x, 0.0, vLength), vAt.y));
  float cover = clamp(vRadius + 0.5 - away, 0.0, 1.0) * min(1.0, vRadius * 2.0);
  if (cover <= 0.0) discard;
  gl_FragColor = vec4(vColor.rgb, vColor.a * cover);
  #include <colorspace_fragment>
}`;

type Cell = {
  source: StreetCell;
  sphere: Sphere;
  state: 'empty' | 'loading' | 'ready';
  mesh: Mesh<InstancedBufferGeometry, ShaderMaterial> | null;
  names: StreetName[];
  seenAt: number;
};

function makeCell(source: StreetCell): Cell {
  const halfKm = ((source.size / 1e5) * 111.2) / 2;
  const radius = (halfKm * Math.SQRT2 * GLOBE_RADIUS) / EARTH_RADIUS_KM;
  const sphere = new Sphere(new Vector3(...centerOf(source)), radius);
  return { source, sphere, state: 'empty', mesh: null, names: [], seenAt: 0 };
}

function buildScene() {
  const plane = new PlaneGeometry();
  const material = new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: {
      viewport: { value: new Vector2(1, 1) },
      widths: { value: new Array<number>(STREET_LEVELS).fill(1) },
      alphas: { value: new Array<number>(STREET_LEVELS).fill(0) },
      large: { value: new Color() },
      small: { value: new Color() },
    },
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  return { plane, material, group: new Group(), cells: [] as Cell[], names: [] as StreetName[] };
}
type Scene = ReturnType<typeof buildScene>;

function buildMesh({ plane, material }: Scene, cell: Cell, { positions, levels }: StreetLines) {
  const geometry = new InstancedBufferGeometry();
  geometry.index = plane.index;
  geometry.setAttribute('position', plane.attributes.position);
  geometry.instanceCount = levels.length;
  const ends = new InstancedInterleavedBuffer(positions, 6);
  geometry.setAttribute('from', new InterleavedBufferAttribute(ends, 3, 0));
  geometry.setAttribute('to', new InterleavedBufferAttribute(ends, 3, 3));
  geometry.setAttribute('level', new InstancedBufferAttribute(levels, 1));
  const mesh = new Mesh(geometry, material);
  mesh.position.copy(cell.sphere.center);
  mesh.frustumCulled = false;
  // Above the lines of the map and below the fog and the routes.
  mesh.renderOrder = cell.source.tier === 'main' ? 2.3 : 2.2;
  return mesh;
}

function release({ group }: Scene, cell: Cell) {
  if (cell.mesh) {
    group.remove(cell.mesh);
    cell.mesh.geometry.dispose();
  }
  Object.assign(cell, { mesh: null, names: [], state: 'empty' });
}

const fadeAt = (spanKm: number, maxSpanKm: number) =>
  Math.min(1, Math.max(0, (maxSpanKm - spanKm) / (maxSpanKm * 0.3)));

/** Streets of the areas that have them, with their names. Only the cells in view are drawn. */
export function Streets({ labels }: { labels: RefObject<HTMLDivElement | null> }) {
  const { camera, gl, invalidate } = useThree();
  const attempt = usePackStore((state) => state.attempts.streets);
  const scene = useMemo(() => buildScene(), []);
  const { street } = useMapStyle();

  const worker = useMemo(() => ({ current: null as Worker | null }), []);
  useEffect(() => {
    const thread = new Worker(new URL('./streets.worker.ts', import.meta.url), { type: 'module' });
    thread.onmessage = ({ data: { id, lines } }: MessageEvent<StreetResponse>) => {
      const cell = scene.cells[id];
      if (cell?.state !== 'loading') return;
      cell.mesh = buildMesh(scene, cell, lines);
      cell.names = lines.names;
      cell.state = 'ready';
      scene.group.add(cell.mesh);
      invalidate();
    };
    worker.current = thread;
    const stop = startPacks('streets', async (pack) => {
      const cells = await readStreetPack(pack);
      if (worker.current !== thread) return;
      scene.cells.push(...cells.map(makeCell));
      invalidate();
    });
    return () => {
      stop();
      thread.terminate();
      worker.current = null;
      for (const cell of scene.cells) release(scene, cell);
      scene.cells = [];
      scene.names = [];
      streetCover.share = 0;
      invalidate();
    };
  }, [scene, worker, attempt, invalidate]);

  useEffect(
    () => () => {
      scene.plane.dispose();
      scene.material.dispose();
    },
    [scene],
  );

  useEffect(() => {
    scene.material.uniforms.large.value.set(street.large);
    scene.material.uniforms.small.value.set(street.small);
    invalidate();
  }, [scene, street, invalidate]);

  useShotFrame(({ center, spanKm }) => {
    const { uniforms } = scene.material;
    const near = Math.log2(NEAR_SPAN_KM);
    const scale = gl.getPixelRatio();
    gl.getDrawingBufferSize(uniforms.viewport.value);
    for (let level = 0; level < STREET_LEVELS; level++) {
      const far = Math.log2(MAX_SPAN_KM[level]);
      const t = Math.min(1, Math.max(0, (far - Math.log2(spanKm)) / (far - near)));
      const [from, to] = [FAR_WIDTHS[level], NEAR_WIDTHS[level]];
      uniforms.widths.value[level] = (from + (to - from) * t) * scale;
      uniforms.alphas.value[level] = fadeAt(spanKm, MAX_SPAN_KM[level]);
    }

    const { lat, lng } = toLatLng(center);
    const isInside = scene.cells.some(({ source: { tier, x, y, size } }) => {
      const [east, north] = [lng * 1e5 - x, lat * 1e5 - y];
      return tier === 'main' && east >= 0 && east < size && north >= 0 && north < size;
    });
    const [covered, open] = COVER_SPAN_KM;
    streetCover.share = isInside ? Math.min(1, Math.max(0, (open - spanKm) / (open - covered))) : 0;

    camera.updateMatrixWorld();
    const frustum = new Frustum().setFromProjectionMatrix(
      new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    const now = performance.now();
    const names: StreetName[] = [];
    scene.cells.forEach((cell, id) => {
      const isWanted =
        spanKm < TIER_SPAN_KM[cell.source.tier] && frustum.intersectsSphere(cell.sphere);
      if (cell.mesh) cell.mesh.visible = isWanted;
      if (!isWanted) return;
      cell.seenAt = now;
      for (const name of cell.names) names.push(name);
      if (cell.state !== 'empty') return;
      cell.state = 'loading';
      worker.current?.postMessage({ id, cell: cell.source } satisfies StreetRequest);
    });
    scene.names = names;

    const ready = scene.cells.filter(({ state }) => state === 'ready');
    if (ready.length <= MAX_CELLS) return;
    ready
      .filter(({ seenAt }) => seenAt < now)
      .sort((a, b) => a.seenAt - b.seenAt)
      .slice(0, ready.length - MAX_CELLS)
      .forEach((cell) => release(scene, cell));
  });

  return (
    <>
      <primitive object={scene.group} />
      <StreetNames
        camera={camera as PerspectiveCamera}
        container={labels}
        namesInView={() => scene.names}
      />
    </>
  );
}

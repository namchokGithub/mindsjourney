import { useThree } from '@react-three/fiber';
import { type RefObject, useEffect, useMemo, useRef } from 'react';
import {
  Color,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  Mesh,
  type PerspectiveCamera,
  PlaneGeometry,
  ShaderMaterial,
  Vector2,
} from 'three';
import { type CellPack, type Square, centerOf, readCellPack } from './cell-pack';
import { cellAt, cellsInView } from './cells-in-view';
import { useMapStyle } from './map-styles';
import { startPacks, usePackStore } from './pack-store';
import { STREET_LEVELS, type StreetLines, type StreetName } from './street-cells';
import { StreetNames } from './street-names';
import { streetCover } from './street-store';
import type { StreetRequest, StreetResponse } from './streets.worker';
import { useShotFrame } from './use-shot-frame';

/** Each level appears below this width of visible ground. */
const MAX_SPAN_KM = [120, 90, 60, 32, 12, 5];
/** Large roads and small ones come in a pack each. */
const TIERS = {
  roads: { maxSpanKm: MAX_SPAN_KM[0], renderOrder: 2.3 },
  streets: { maxSpanKm: MAX_SPAN_KM[4], renderOrder: 2.2 },
};
type Tier = keyof typeof TIERS;
/** Width in pixels when a level appears, and at 2 km of visible ground. */
const FAR_WIDTHS = [1.6, 1.3, 1.1, 1, 0.8, 0.7];
const NEAR_WIDTHS = [6, 5, 4.2, 3.4, 2.4, 1.6];
const NEAR_SPAN_KM = 2;
/** The coarse roads of the whole world fade out between these widths, inside the area with streets. */
const COVER_SPAN_KM = [50, 90];
/** Cells outside the view stay until there are more than this, so that going back is instant. */
const MAX_CELLS = 120;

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
  mesh: Mesh<InstancedBufferGeometry, ShaderMaterial> | null;
  names: StreetName[];
  seenAt: number;
};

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
  return { plane, material, group: new Group(), cells: new Map<string, Cell>() };
}
type Scene = ReturnType<typeof buildScene>;

function buildMesh(
  { plane, material }: Scene,
  square: Square,
  { positions, levels }: StreetLines,
  tier: Tier,
) {
  const geometry = new InstancedBufferGeometry();
  geometry.index = plane.index;
  geometry.setAttribute('position', plane.attributes.position);
  geometry.instanceCount = levels.length;
  const ends = new InstancedInterleavedBuffer(positions, 6);
  geometry.setAttribute('from', new InterleavedBufferAttribute(ends, 3, 0));
  geometry.setAttribute('to', new InterleavedBufferAttribute(ends, 3, 3));
  geometry.setAttribute('level', new InstancedBufferAttribute(levels, 1));
  const mesh = new Mesh(geometry, material);
  mesh.position.set(...centerOf(square));
  mesh.frustumCulled = false;
  // Above the lines of the map and below the fog and the routes.
  mesh.renderOrder = TIERS[tier].renderOrder;
  return mesh;
}

function release({ group, cells }: Scene, key: string) {
  const mesh = cells.get(key)?.mesh;
  cells.delete(key);
  if (!mesh) return;
  group.remove(mesh);
  mesh.geometry.dispose();
}

const fadeAt = (spanKm: number, maxSpanKm: number) =>
  Math.min(1, Math.max(0, (maxSpanKm - spanKm) / (maxSpanKm * 0.3)));

/** The roads of one pack. Only the cells in view are drawn. */
function StreetTier({ tier, names }: { tier: Tier; names: RefObject<Record<Tier, StreetName[]>> }) {
  const { camera, gl, invalidate } = useThree();
  const size = useThree((state) => state.size);
  const attempt = usePackStore((state) => state.attempts[tier]);
  const scene = useMemo(() => buildScene(), []);
  const source = useRef<{ pack: CellPack; worker: Worker } | null>(null);
  const { street } = useMapStyle();

  useEffect(() => {
    const worker = new Worker(new URL('./streets.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data: { key, square, lines } }: MessageEvent<StreetResponse>) => {
      const cell = scene.cells.get(key);
      if (!cell || cell.mesh) return;
      cell.mesh = buildMesh(scene, square, lines, tier);
      cell.names = lines.names;
      scene.group.add(cell.mesh);
      invalidate();
    };
    const shared = names.current;
    let isStale = false;
    const stop = startPacks(tier, async (blob) => {
      const pack = await readCellPack(blob);
      if (isStale) return;
      source.current = { pack, worker };
      invalidate();
    });
    return () => {
      isStale = true;
      stop();
      worker.terminate();
      source.current = null;
      for (const key of scene.cells.keys()) release(scene, key);
      shared[tier] = [];
      if (tier === 'roads') streetCover.share = 0;
      invalidate();
    };
  }, [scene, tier, names, attempt, invalidate]);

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

  useShotFrame((shot) => {
    const { spanKm } = shot;
    names.current[tier] = [];
    if (!source.current) return;
    const { pack, worker } = source.current;
    if (tier === 'roads') {
      const [covered, open] = COVER_SPAN_KM;
      const share = Math.min(1, Math.max(0, (open - spanKm) / (open - covered)));
      streetCover.share = pack.has(...cellAt(pack, shot.center)) ? share : 0;
    }
    scene.group.visible = spanKm < TIERS[tier].maxSpanKm;
    if (!scene.group.visible) return;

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

    const now = performance.now();
    for (const { key, column, row, square } of cellsInView(pack, camera, shot, size)) {
      let cell = scene.cells.get(key);
      if (!cell) {
        cell = { mesh: null, names: [], seenAt: now };
        scene.cells.set(key, cell);
        worker.postMessage({ key, square, data: pack.find(column, row)! } satisfies StreetRequest);
      }
      cell.seenAt = now;
      for (const name of cell.names) names.current[tier].push(name);
    }

    for (const { mesh, seenAt } of scene.cells.values()) if (mesh) mesh.visible = seenAt === now;
    if (scene.cells.size <= MAX_CELLS) return;
    [...scene.cells]
      .filter(([, { seenAt }]) => seenAt < now)
      .sort(([, a], [, b]) => a.seenAt - b.seenAt)
      .slice(0, scene.cells.size - MAX_CELLS)
      .forEach(([key]) => release(scene, key));
  });

  return <primitive object={scene.group} />;
}

/** Roads of Thailand with their names. The small ones are a large download, so they are a choice. */
export function Streets({
  hasSmall,
  labels,
}: {
  hasSmall: boolean;
  labels: RefObject<HTMLDivElement | null>;
}) {
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const names = useRef<Record<Tier, StreetName[]>>({ roads: [], streets: [] });
  return (
    <>
      <StreetTier tier="roads" names={names} />
      {hasSmall && <StreetTier tier="streets" names={names} />}
      <StreetNames camera={camera} container={labels} names={names} />
    </>
  );
}

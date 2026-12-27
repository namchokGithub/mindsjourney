import { useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import {
  BufferAttribute,
  BufferGeometry,
  Frustum,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  SRGBColorSpace,
  Texture,
} from 'three';
import { type Vec3, GLOBE_RADIUS, angleBetween, toUnit } from '@/domain/geo';
import { MAP_STYLES } from './map-styles';
import { type PackImage, type SharpStyleName, loadPacks } from './picture-pack';
import { setPictureDownload, usePictureStore } from './picture-store';
import { useShotFrame } from './use-shot-frame';

/** Share of a picture over which its border fades into the ground around it. */
const FADE_SHARE = 0.06;
/** A picture is drawn when a screen pixel covers fewer meters than this. */
const MAX_METERS_PER_PIXEL = {
  country: 8000,
  region: 1200,
  'region-tile': 80,
  area: 350,
  tile: 20,
  relief: 8000,
  'relief-tile': 200,
};
/** The Sentinel pictures are brighter than the picture of the whole world. */
const SENTINEL_TINT = '#9a9ea8';
/** Pictures that match the picture of the whole world, so they get the same tint. */
const WORLD_TINTS: Partial<Record<PackImage['level'], string>> = {
  country: MAP_STYLES.satellite.surface.tint,
  relief: MAP_STYLES.geo.surface.tint,
  'relief-tile': MAP_STYLES.geo.surface.tint,
};
/** Above the globe and below the borders. Sharper pictures cover the others. */
const RENDER_ORDER = {
  country: 0.5,
  region: 0.55,
  'region-tile': 0.6,
  area: 0.65,
  tile: 0.7,
  relief: 0.5,
  'relief-tile': 0.6,
};
/** One tile needs about 6 MB of graphics memory. */
const MAX_TILES = 40;

/** A curved patch of ground. Its border is transparent where the whole picture ends. */
function buildPatch({ level, bounds, area }: PackImage): BufferGeometry {
  const { south, west, north, east } = bounds;
  const steps = level === 'country' || level === 'relief' ? 48 : 16;
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const fade = (value: number, from: number, to: number) =>
    Math.min(1, Math.max(0, Math.min(value - from, to - value) / ((to - from) * FADE_SHARE)));
  for (let row = 0; row <= steps; row++)
    for (let column = 0; column <= steps; column++) {
      const lat = north + ((south - north) * row) / steps;
      const lng = west + ((east - west) * column) / steps;
      positions.push(...toUnit(lat, lng).map((value) => value * GLOBE_RADIUS));
      // The first row of the picture is the north side.
      uvs.push(column / steps, row / steps);
      const alpha = fade(lat, area.south, area.north) * fade(lng, area.west, area.east);
      colors.push(1, 1, 1, alpha);
      if (row === steps || column === steps) continue;
      const at = row * (steps + 1) + column;
      const below = at + steps + 1;
      indices.push(at, below, at + 1, below, below + 1, at + 1);
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(Float32Array.from(positions), 3));
  geometry.setAttribute('uv', new BufferAttribute(Float32Array.from(uvs), 2));
  geometry.setAttribute('color', new BufferAttribute(Float32Array.from(colors), 4));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  return geometry;
}

const isTile = ({ level }: Patch) => level.endsWith('tile');

type Patch = {
  level: PackImage['level'];
  center: Vec3;
  mesh: Mesh<BufferGeometry, MeshBasicMaterial>;
  picture: Blob;
  state: 'empty' | 'loading' | 'ready';
  /** Counts loads, so that a picture that was dropped while decoding is not used. */
  loads: number;
};

function makePatch(image: PackImage): Patch {
  const { level, bounds, picture } = image;
  const material = new MeshBasicMaterial({
    color: WORLD_TINTS[level] ?? SENTINEL_TINT,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
  });
  const mesh = new Mesh(buildPatch(image), material);
  mesh.renderOrder = RENDER_ORDER[level];
  mesh.visible = false;
  const center = toUnit((bounds.south + bounds.north) / 2, (bounds.west + bounds.east) / 2);
  return { level, center, mesh, picture, state: 'empty', loads: 0 };
}

function release(patch: Patch) {
  const { material } = patch.mesh;
  (material.map?.image as ImageBitmap | undefined)?.close();
  material.map?.dispose();
  material.map = null;
  patch.mesh.visible = false;
  patch.state = 'empty';
  patch.loads++;
}

/** Sharper pictures of Thailand over the picture of the world. */
export function SharpGround({ style }: { style: SharpStyleName }) {
  const { camera, gl, invalidate } = useThree();
  const size = useThree((state) => state.size);
  const attempt = usePictureStore((state) => state.attempt);
  const scene = useMemo(() => ({ group: new Group(), patches: [] as Patch[], isGone: false }), []);

  useEffect(() => {
    scene.isGone = false;
    const controller = new AbortController();
    const { signal } = controller;
    // Without any pack the picture of the world stays, for example when the first use is offline.
    void loadPacks(style, {
      signal,
      onLoad: (images) => {
        if (signal.aborted) return;
        const patches = images.map(makePatch);
        scene.patches.push(...patches);
        scene.group.add(...patches.map(({ mesh }) => mesh));
        invalidate();
      },
      onProgress: (loadedBytes, totalBytes) => {
        if (signal.aborted) return;
        setPictureDownload({ status: 'loading', style, loadedBytes, totalBytes });
      },
    }).then((isComplete) => {
      if (signal.aborted) return;
      setPictureDownload(isComplete ? { status: 'idle' } : { status: 'failed', style });
    });
    return () => {
      controller.abort();
      setPictureDownload({ status: 'idle' });
      scene.isGone = true;
      for (const patch of scene.patches) {
        release(patch);
        patch.mesh.geometry.dispose();
        patch.mesh.material.dispose();
      }
      scene.group.clear();
      scene.patches = [];
    };
  }, [scene, style, attempt, invalidate]);

  const load = async (patch: Patch) => {
    patch.state = 'loading';
    const id = patch.loads;
    const bitmap = await createImageBitmap(patch.picture, { premultiplyAlpha: 'none' });
    // The camera can leave, or the style can change, while the picture is decoded.
    if (patch.loads !== id) return bitmap.close();
    const texture = new Texture(bitmap);
    texture.flipY = false;
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 8;
    texture.needsUpdate = true;
    patch.mesh.material.map = texture;
    patch.mesh.material.needsUpdate = true;
    patch.state = 'ready';
    invalidate();
  };

  useShotFrame(({ center, spanKm }) => {
    const pixels = Math.min(size.width, size.height) * gl.getPixelRatio();
    const metersPerPixel = (spanKm * 1000) / pixels;
    camera.updateMatrixWorld();
    const frustum = new Frustum().setFromProjectionMatrix(
      new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    const wanted = new Set(
      scene.patches
        .filter(
          ({ level, mesh }) =>
            metersPerPixel < MAX_METERS_PER_PIXEL[level] &&
            frustum.intersectsSphere(mesh.geometry.boundingSphere!),
        )
        // The limit must not drop the large pictures, so they come before the tiles.
        .sort(
          (a, b) =>
            Number(isTile(a)) - Number(isTile(b)) ||
            angleBetween(a.center, center) - angleBetween(b.center, center),
        )
        .slice(0, MAX_TILES),
    );
    for (const patch of scene.patches) {
      if (!wanted.has(patch)) {
        if (patch.state !== 'empty') release(patch);
        continue;
      }
      if (patch.state === 'empty') void load(patch).catch(() => undefined);
      patch.mesh.visible = patch.state === 'ready';
      const limit = MAX_METERS_PER_PIXEL[patch.level];
      // Tiles show the same picture as the larger one below them, so they need no fade.
      patch.mesh.material.opacity = isTile(patch)
        ? 1
        : Math.min(1, (limit - metersPerPixel) / (limit * 0.5));
    }
  });

  return <primitive object={scene.group} />;
}

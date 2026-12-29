import { useThree } from '@react-three/fiber';
import { LockKeyhole } from 'lucide-react';
import { type RefObject, useEffect, useMemo } from 'react';
import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  NotEqualStencilFunc,
  type PerspectiveCamera,
  ReplaceStencilOp,
} from 'three';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { copy } from '@/copy';
import { GLOBE_RADIUS, toUnit } from '@/domain/geo';
import { type HiddenCircle, isInCircle, pointOnEdge } from '@/domain/hidden-ground';
import type { LatLng } from '@/domain/types';
import { project } from './camera-rig';
import { type LabelBox, labelSpace } from './label-space';
import { GLOBE_COLORS, PRIVATE_COLOR } from './palette';
import { useShotFrame } from './use-shot-frame';

const DASHES = 32;
const DASH_SHARE = 0.6;
const PIECES_PER_DASH = 6;
const FILL_PIECES = 96;
const FILL_OPACITY = 0.45;
/** Radius on the screen, in pixels. A smaller area shows nothing. */
const MIN_PIXELS = 16;
const FULL_PIXELS = 28;
const NAME_PIXELS = 62;
/** Size of the lock and its name on the screen, as the class `private-badge` draws them. */
const BADGE = { lock: 26, name: 112, height: 44 };

const onGround = ({ lat, lng }: LatLng) =>
  toUnit(lat, lng).map((value) => value * GLOBE_RADIUS) as [number, number, number];

/** The dashes around all areas. Where two areas overlap, only the edge around both shows. */
function buildEdge(areas: HiddenCircle[]) {
  const positions: number[] = [];
  const step = (2 * Math.PI) / DASHES;
  for (const area of areas) {
    const others = areas.filter((other) => other !== area);
    const pointAt = (piece: number) => {
      const dash = Math.floor(piece / PIECES_PER_DASH);
      const share = ((piece % PIECES_PER_DASH) / PIECES_PER_DASH) * DASH_SHARE;
      return pointOnEdge(area, (dash + share) * step);
    };
    for (let piece = 0; piece < DASHES * PIECES_PER_DASH; piece++) {
      const from = pointAt(piece);
      const dash = Math.floor(piece / PIECES_PER_DASH);
      const isLast = piece % PIECES_PER_DASH === PIECES_PER_DASH - 1;
      const to = isLast ? pointOnEdge(area, (dash + DASH_SHARE) * step) : pointAt(piece + 1);
      if (others.some((other) => isInCircle(from, other) || isInCircle(to, other))) continue;
      positions.push(...onGround(from), ...onGround(to));
    }
  }
  const geometry = new LineSegmentsGeometry();
  geometry.setPositions(positions);
  const material = new LineMaterial({
    color: PRIVATE_COLOR,
    linewidth: 1.8,
    transparent: true,
    depthWrite: false,
  });
  const edge = new LineSegments2(geometry, material);
  edge.frustumCulled = false;
  // Above the ends of the routes, below the places.
  edge.renderOrder = 3.97;
  return edge;
}

/** Darkens the ground inside. */
function buildFill(area: HiddenCircle) {
  const points = [
    area.center,
    ...Array.from({ length: FILL_PIECES }, (_, i) =>
      pointOnEdge(area, (i / FILL_PIECES) * 2 * Math.PI),
    ),
  ];
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    'position',
    new BufferAttribute(Float32Array.from(points.flatMap(onGround)), 3),
  );
  geometry.setIndex(
    Array.from({ length: FILL_PIECES }, (_, i) => [0, i + 1, ((i + 1) % FILL_PIECES) + 1]).flat(),
  );
  const material = new MeshBasicMaterial({
    color: GLOBE_COLORS.background,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    // Each pixel gets dark once, also where areas overlap.
    stencilWrite: true,
    stencilRef: 1,
    stencilFunc: NotEqualStencilFunc,
    stencilZPass: ReplaceStencilOp,
  });
  const fill = new Mesh(geometry, material);
  fill.frustumCulled = false;
  // Above the map and its layers, below the routes.
  fill.renderOrder = 2.9;
  return fill;
}

/** Marks the ground that is hidden around home and work, and moves the badges to its middle. */
export function PrivateAreas({
  areas,
  badges,
}: {
  areas: HiddenCircle[];
  badges: RefObject<HTMLDivElement | null>;
}) {
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const size = useThree((state) => state.size);
  const invalidate = useThree((state) => state.invalidate);
  const drawings = useMemo(
    () => ({ edge: buildEdge(areas), fills: areas.map(buildFill) }),
    [areas],
  );

  useEffect(() => {
    invalidate();
    return () => {
      for (const { geometry, material } of [drawings.edge, ...drawings.fills]) {
        geometry.dispose();
        material.dispose();
      }
      labelSpace.privateAreas = [];
      invalidate();
    };
  }, [drawings, invalidate]);

  useShotFrame(({ spanKm }) => {
    const pixelsPerKm = Math.min(size.width, size.height) / spanKm;
    // Every area has the radius that the user chose.
    const pixels = areas[0].radiusKm * pixelsPerKm;
    const strength = Math.min(1, Math.max(0, (pixels - MIN_PIXELS) / (FULL_PIXELS - MIN_PIXELS)));
    drawings.edge.visible = strength > 0;
    drawings.edge.material.opacity = strength;
    for (const fill of drawings.fills) {
      fill.visible = strength > 0;
      fill.material.opacity = strength * FILL_OPACITY;
    }

    const hasName = pixels >= NAME_PIXELS;
    const width = hasName ? BADGE.name : BADGE.lock;
    const height = hasName ? BADGE.height : BADGE.lock;
    const taken: { x: number; y: number }[] = [];
    areas.forEach(({ center }, i) => {
      const badge = badges.current?.children[i] as HTMLElement | undefined;
      if (!badge) return;
      const at =
        strength > 0 && project(camera, toUnit(center.lat, center.lng), size.width, size.height);
      // Areas that overlap share one badge when there is no room for two.
      const isFree =
        at &&
        taken.every(({ x, y }) => Math.abs(x - at.x) >= width || Math.abs(y - at.y) >= height);
      badge.style.visibility = isFree ? 'visible' : 'hidden';
      if (!isFree) return;
      taken.push(at);
      badge.style.opacity = String(strength);
      badge.toggleAttribute('data-named', hasName);
      badge.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px) translate(-50%, -50%)`;
    });
    labelSpace.privateAreas = taken.flatMap(({ x, y }): LabelBox[] => {
      const box = { x: x - width / 2, width };
      return hasName
        ? [-height / 4, height / 4].map((dy) => ({ ...box, y: y + dy }))
        : [{ ...box, y }];
    });
  });

  return (
    <>
      <primitive object={drawings.edge} />
      {drawings.fills.map((fill) => (
        <primitive key={fill.uuid} object={fill} />
      ))}
    </>
  );
}

/** The locks over the canvas, in the order of the areas. */
export function PrivateBadges({
  areas,
  ref,
}: {
  areas: HiddenCircle[];
  ref: RefObject<HTMLDivElement | null>;
}) {
  return (
    <div
      ref={ref}
      aria-hidden
      className="pointer-events-none absolute inset-0"
      style={{ color: PRIVATE_COLOR }}
    >
      {areas.map((_, i) => (
        <span key={i} className="private-badge" style={{ visibility: 'hidden' }}>
          <LockKeyhole />
          <span>{copy.hide.area}</span>
        </span>
      ))}
    </div>
  );
}

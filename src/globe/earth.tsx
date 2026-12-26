import { useThree } from '@react-three/fiber';
import { useEffect, useState } from 'react';
import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  LineBasicMaterial,
  LineSegments,
  MeshBasicMaterial,
  SRGBColorSpace,
} from 'three';
import ThreeGlobe from 'three-globe';
import { GLOBE_RADIUS, toUnit } from '@/domain/geo';
import { fetchCountries } from '@/places/map-files';
import type { Country } from '@/places/place-lookup';
import { DETAIL_SPAN_KM } from './detail-layers';
import { GLOBE_COLORS } from './palette';
import { useShotFrame } from './use-shot-frame';

const TEXTURE_WIDTH = 4096;
/** The sphere sits slightly below the lines, so that they never fight for the same depth. */
const SPHERE_SCALE = 0.9998;

function drawLand(countries: Country[]): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = TEXTURE_WIDTH;
  canvas.height = TEXTURE_WIDTH / 2;
  const context = canvas.getContext('2d')!;
  context.fillStyle = GLOBE_COLORS.sea;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = GLOBE_COLORS.land;
  for (const rings of countries.flatMap((country) => country.polygons)) {
    context.beginPath();
    for (const ring of rings) {
      for (let i = 0; i < ring.length; i += 2) {
        const x = ((ring[i] + 180) / 360) * canvas.width;
        const y = ((90 - ring[i + 1]) / 180) * canvas.height;
        if (i === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      }
      context.closePath();
    }
    context.fill('evenodd');
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Natural Earth cuts polygons at the antimeridian and the pole. Those cuts are not borders. */
const isCut = (lng1: number, lat1: number, lng2: number, lat2: number) =>
  (Math.abs(lng1) > 179.99 && Math.abs(lng2) > 179.99) || (lat1 < -89.9 && lat2 < -89.9);

function buildBorders(countries: Country[]): LineSegments<BufferGeometry, LineBasicMaterial> {
  const positions: number[] = [];
  for (const ring of countries.flatMap((country) => country.polygons.flat())) {
    let previous = toUnit(ring[1], ring[0]);
    for (let i = 2; i < ring.length; i += 2) {
      const next = toUnit(ring[i + 1], ring[i]);
      if (!isCut(ring[i - 2], ring[i - 1], ring[i], ring[i + 1]))
        positions.push(...previous, ...next);
      previous = next;
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(Float32Array.from(positions), 3));
  const material = new LineBasicMaterial({ color: GLOBE_COLORS.border, transparent: true });
  const borders = new LineSegments(geometry, material);
  borders.scale.setScalar(GLOBE_RADIUS);
  borders.renderOrder = 1;
  return borders;
}

function buildEarth(countries: Country[]) {
  const texture = drawLand(countries);
  const material = new MeshBasicMaterial({ map: texture });
  const globe = new ThreeGlobe({ animateIn: false, waitForGlobeReady: false })
    .showAtmosphere(true)
    .atmosphereColor(GLOBE_COLORS.atmosphere)
    .atmosphereAltitude(0.18)
    .globeMaterial(material);
  globe.scale.setScalar(SPHERE_SCALE);
  const borders = buildBorders(countries);
  const dispose = () => {
    texture.dispose();
    material.dispose();
    borders.geometry.dispose();
    borders.material.dispose();
    globe._destructor?.();
  };
  return { globe, borders, dispose };
}

export function Earth({ hasDetail, onError }: { hasDetail: () => boolean; onError: () => void }) {
  const [earth, setEarth] = useState<ReturnType<typeof buildEarth> | null>(null);
  const invalidate = useThree((state) => state.invalidate);

  useEffect(() => {
    let current: ReturnType<typeof buildEarth> | null = null;
    let isStale = false;
    fetchCountries().then((countries) => {
      if (isStale) return;
      current = buildEarth(countries);
      setEarth(current);
      invalidate();
    }, onError);
    return () => {
      isStale = true;
      current?.dispose();
    };
  }, [invalidate, onError]);

  useShotFrame(({ spanKm }) => {
    // The detailed coastline replaces this simplified one near the ground.
    if (earth) earth.borders.visible = spanKm > DETAIL_SPAN_KM || !hasDetail();
  });

  if (!earth) return null;
  return (
    <>
      <primitive object={earth.globe} />
      <primitive object={earth.borders} />
    </>
  );
}

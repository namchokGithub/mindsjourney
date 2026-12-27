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
  Texture,
} from 'three';
import ThreeGlobe from 'three-globe';
import { GLOBE_RADIUS, toUnit } from '@/domain/geo';
import { fetchCountries } from '@/places/map-files';
import type { Country } from '@/places/place-lookup';
import { DETAIL_SPAN_KM } from './detail-layers';
import { crossfadeMap } from './crossfade';
import {
  type FlatSurface,
  type MapStyle,
  DARK_SURFACE,
  MAP_STYLES,
  useDrawnStyleStore,
  useMapStyleStore,
} from './map-styles';
import { GLOBE_COLORS } from './palette';
import { useShotFrame } from './use-shot-frame';

const TEXTURE_WIDTH = 4096;
/** The sphere sits slightly below the lines, so that they never fight for the same depth. */
const SPHERE_SCALE = 0.9998;

function toMap(texture: Texture): Texture {
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

function drawLand(countries: Country[], { sea, land }: FlatSurface): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = TEXTURE_WIDTH;
  canvas.height = TEXTURE_WIDTH / 2;
  const context = canvas.getContext('2d')!;
  context.fillStyle = sea;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = land;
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
  return toMap(new CanvasTexture(canvas));
}

async function loadPicture(file: string): Promise<Texture> {
  const image = new Image();
  image.src = `${import.meta.env.BASE_URL}map/${file}`;
  await image.decode();
  return toMap(new Texture(image));
}

async function loadSurface(countries: Country[], surface: MapStyle['surface']) {
  if (surface.kind === 'flat') return { map: drawLand(countries, surface), tint: '#ffffff' };
  try {
    return { map: await loadPicture(surface.file), tint: surface.tint };
  } catch {
    // Without the picture the globe stays usable with plain land.
    return { map: drawLand(countries, DARK_SURFACE), tint: '#ffffff' };
  }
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
  const material = new LineBasicMaterial({ transparent: true });
  const borders = new LineSegments(geometry, material);
  borders.scale.setScalar(GLOBE_RADIUS);
  borders.renderOrder = 1;
  return borders;
}

function buildEarth(countries: Country[]) {
  const material = new MeshBasicMaterial({ color: DARK_SURFACE.sea });
  const globe = new ThreeGlobe({ animateIn: false, waitForGlobeReady: false })
    .showAtmosphere(true)
    .atmosphereColor(GLOBE_COLORS.atmosphere)
    .atmosphereAltitude(0.18)
    .globeMaterial(material);
  globe.scale.setScalar(SPHERE_SCALE);
  const borders = buildBorders(countries);
  const dispose = () => {
    material.map?.dispose();
    material.dispose();
    borders.geometry.dispose();
    borders.material.dispose();
    globe._destructor?.();
  };
  return { countries, material, globe, borders, dispose };
}

export function Earth({
  hasDetail,
  onReady,
  onError,
}: {
  hasDetail: () => boolean;
  /** The globe has its surface. Runs again when the map style changes. */
  onReady: () => void;
  onError: () => void;
}) {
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

  const name = useMapStyleStore((state) => state.name);
  useEffect(() => {
    if (!earth) return;
    let isStale = false;
    const { material, borders } = earth;
    const style: MapStyle = MAP_STYLES[name];
    loadSurface(earth.countries, style.surface).then(({ map, tint }) => {
      if (isStale) return map.dispose();
      if (material.map) crossfadeMap();
      useDrawnStyleStore.setState({ name });
      material.map?.dispose();
      material.map = map;
      material.color.set(tint);
      material.needsUpdate = true;
      borders.material.color.set(style.border.color);
      borders.material.opacity = style.border.opacity;
      invalidate();
      onReady();
    });
    return () => {
      isStale = true;
    };
  }, [earth, name, invalidate, onReady]);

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

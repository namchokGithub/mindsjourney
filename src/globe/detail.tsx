import { useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { BufferAttribute, BufferGeometry, LineBasicMaterial, LineSegments } from 'three';
import { type Vec3, EARTH_RADIUS_KM, angleBetween } from '@/domain/geo';
import {
  type DetailRequest,
  type DetailResponse,
  DETAIL_LAYERS,
  DETAIL_SPAN_KM,
} from './detail-layers';
import { useMapStyle } from './map-styles';
import { streetCover } from './street-store';
import { useShotFrame } from './use-shot-frame';

const LOAD_RADIUS = 1800 / EARTH_RADIUS_KM;
const RELOAD_DISTANCE = 500 / EARTH_RADIUS_KM;

/** Detailed lines around the camera. A worker keeps the full layers and sends the nearby part. */
export function Detail({ onReady }: { onReady: () => void }) {
  const invalidate = useThree((state) => state.invalidate);
  const worker = useRef<Worker | null>(null);
  const requested = useRef<{ id: number; center: Vec3 | null }>({ id: 0, center: null });

  const layers = useMemo(
    () =>
      DETAIL_LAYERS.map((layer) => {
        const material = new LineBasicMaterial({
          transparent: true,
          depthWrite: false,
        });
        const lines = new LineSegments(new BufferGeometry(), material);
        lines.renderOrder = 2;
        lines.frustumCulled = false;
        lines.visible = false;
        return { ...layer, lines, material };
      }),
    [],
  );

  useEffect(
    () => () => {
      worker.current?.terminate();
      worker.current = null;
      requested.current = { id: 0, center: null };
    },
    [],
  );

  const { detail } = useMapStyle();
  useEffect(() => {
    for (const { name, material } of layers) material.color.set(detail[name].color);
    invalidate();
  }, [layers, detail, invalidate]);

  const load = (center: Vec3) => {
    if (!worker.current) {
      worker.current = new Worker(new URL('./detail.worker.ts', import.meta.url), {
        type: 'module',
      });
      worker.current.onmessage = ({ data }: MessageEvent<DetailResponse>) => {
        if (data.id !== requested.current.id) return;
        layers.forEach(({ lines }, i) => {
          lines.geometry.dispose();
          lines.geometry = new BufferGeometry();
          lines.geometry.setAttribute('position', new BufferAttribute(data.positions[i], 3));
        });
        onReady();
        invalidate();
      };
    }
    requested.current = { id: requested.current.id + 1, center };
    worker.current.postMessage({
      id: requested.current.id,
      center,
      radius: LOAD_RADIUS,
    } satisfies DetailRequest);
  };

  useShotFrame(({ center, spanKm }) => {
    for (const { name, lines, material, maxSpanKm } of layers) {
      const fade = Math.min(1, Math.max(0, (maxSpanKm - spanKm) / (maxSpanKm * 0.35)));
      lines.visible = fade > 0 && lines.geometry.hasAttribute('position');
      // The streets show the same roads in the right place.
      const uncovered = name === 'roads' ? 1 - streetCover.share : 1;
      material.opacity = detail[name].opacity * fade * uncovered;
    }
    if (spanKm > DETAIL_SPAN_KM) return;
    const last = requested.current.center;
    if (!last || angleBetween(last, center) > RELOAD_DISTANCE) load(center);
  });

  return layers.map(({ name, lines }) => <primitive key={name} object={lines} />);
}

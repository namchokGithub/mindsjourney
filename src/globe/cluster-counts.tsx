import { useThree } from '@react-three/fiber';
import { type RefObject, useEffect, useRef } from 'react';
import { type PerspectiveCamera, Vector3 } from 'three';
import { type Vec3, toUnit } from '@/domain/geo';
import type { Cluster } from '@/view/cluster-places';
import { project } from './camera-rig';
import { covered, drawn } from './cluster-store';
import { useShotFrame } from './use-shot-frame';

/** The clusters with the most visited places come first. More numbers could slow the page down. */
const MAX_COUNTS = 150;

/** Writes the number of places on each cluster. */
export function ClusterCounts({ container }: { container: RefObject<HTMLDivElement | null> }) {
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const size = useThree((state) => state.size);
  const written = useRef<Cluster[] | null>(null);
  const vehicle = useRef(new Vector3());
  const counts = useRef<{ unit: Vec3; element: HTMLSpanElement }[]>([]);

  useEffect(
    () => () => {
      for (const { element } of counts.current) element.remove();
      counts.current = [];
      written.current = null;
    },
    [],
  );

  useShotFrame(() => {
    if (written.current !== drawn.clusters) {
      written.current = drawn.clusters;
      for (const { element } of counts.current) element.remove();
      counts.current = drawn.clusters
        .filter(({ members }) => members.length > 1)
        .slice(0, MAX_COUNTS)
        .map(({ place, members }) => {
          const element = document.createElement('span');
          element.className = 'globe-count';
          element.textContent = members.length.toLocaleString('en-GB');
          container.current?.append(element);
          return { unit: toUnit(place.at.lat, place.at.lng), element };
        });
    }
    const { x, y } = vehicle.current.copy(covered.at).project(camera);
    const vehicleX = ((x + 1) / 2) * size.width;
    const vehicleY = ((1 - y) / 2) * size.height;
    for (const { unit, element } of counts.current) {
      const at = project(camera, unit, size.width, size.height);
      const isFree = at && Math.hypot(at.x - vehicleX, at.y - vehicleY) >= covered.pixels;
      element.style.visibility = isFree ? 'visible' : 'hidden';
      if (at)
        element.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px) translate(-50%, -50%)`;
    }
  });

  return null;
}

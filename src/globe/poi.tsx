import { useThree } from '@react-three/fiber';
import { type RefObject, useEffect, useRef } from 'react';
import type { PerspectiveCamera } from 'three';
import { toUnit } from '@/domain/geo';
import type { Shot } from './camera-model';
import { project } from './camera-rig';
import { type CellPack, readCellPack, unzip } from './cell-pack';
import { useCameraStore } from './camera-store';
import { cellsInView } from './cells-in-view';
import { drawn } from './cluster-store';
import { type LabelBox, labelSpace } from './label-space';
import { startPacks, usePackStore } from './pack-store';
import { POI_MAX_SPAN_KM, type Poi, candidatesAt, decodePois } from './poi-cells';
import { useSettledPick } from './use-settled-pick';
import { useShotFrame } from './use-shot-frame';

const MAX_PLACES = 30;
const PIXELS_PER_PLACE = 26_000;
const MAX_CELLS = 150;
/** These match the class `globe-poi`. */
const ICON_RADIUS = 9;
const CHARACTER_WIDTH = 6;
const MAX_NAME_WIDTH = 150;
const HEIGHT = 20;
const GAP = 6;

const SVG = 'http://www.w3.org/2000/svg';

function createElement({ kind, name }: Poi): HTMLSpanElement {
  const element = document.createElement('span');
  element.className = 'globe-poi';
  const icon = document.createElementNS(SVG, 'svg');
  const use = document.createElementNS(SVG, 'use');
  use.setAttribute('href', `#poi-${kind}`);
  icon.append(use);
  const text = document.createElement('span');
  text.textContent = name;
  element.append(icon, text);
  return element;
}

const boxOf = ({ name }: Poi, { x, y }: { x: number; y: number }): LabelBox => ({
  x: x - ICON_RADIUS,
  y,
  width: 2 * ICON_RADIUS + 4 + Math.min(MAX_NAME_WIDTH, name.length * CHARACTER_WIDTH),
});
const overlaps = (a: LabelBox, b: LabelBox) =>
  Math.abs(a.y - b.y) < HEIGHT && a.x < b.x + b.width + GAP && b.x < a.x + a.width + GAP;

/** Points of interest in Thailand. Needs `PoiSymbols` in the page. */
export function PointsOfInterest({ container }: { container: RefObject<HTMLDivElement | null> }) {
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const size = useThree((state) => state.size);
  const invalidate = useThree((state) => state.invalidate);
  const attempt = usePackStore((state) => state.attempts.poi);
  const pack = useRef<CellPack | null>(null);
  /** A cell that is still loading has an empty list. */
  const cells = useRef(new Map<string, Poi[]>());
  const version = useRef(0);
  const shown = useRef<{ poi: Poi; element: HTMLSpanElement }[]>([]);

  useEffect(() => {
    const loaded = cells.current;
    const stop = startPacks('poi', async (blob) => {
      pack.current = await readCellPack(blob);
      version.current++;
      invalidate();
    });
    return () => {
      stop();
      pack.current = null;
      loaded.clear();
      for (const { element } of shown.current) element.remove();
      shown.current = [];
    };
  }, [attempt, invalidate]);

  const cellsAt = (source: CellPack, shot: Shot): Poi[][] => {
    const wanted = cellsInView(source, camera, shot, size);
    for (const { key, column, row, square } of wanted) {
      const known = cells.current.get(key);
      // The oldest cells are the first ones in the map.
      cells.current.delete(key);
      if (!known)
        void unzip(source.find(column, row)!).then((bytes) => {
          if (pack.current !== source || !cells.current.has(key)) return;
          cells.current.set(key, decodePois(bytes, square));
          version.current++;
          invalidate();
        });
      cells.current.set(key, known ?? []);
    }
    const surplus = cells.current.size - Math.max(MAX_CELLS, wanted.length);
    for (const key of [...cells.current.keys()].slice(0, Math.max(0, surplus)))
      cells.current.delete(key);
    return wanted.map(({ key }) => cells.current.get(key)!);
  };

  const choose = (shot: Shot): Poi[] => {
    if (!pack.current || shot.spanKm >= POI_MAX_SPAN_KM) return [];
    const limit = Math.min(MAX_PLACES, (size.width * size.height) / PIXELS_PER_PLACE);
    const taken: LabelBox[] = [...labelSpace.boxes];
    for (const { place } of [...drawn.clusters, ...drawn.waiting]) {
      const at = project(camera, toUnit(place.at.lat, place.at.lng), size.width, size.height);
      if (at) taken.push({ x: at.x - ICON_RADIUS, y: at.y, width: 2 * ICON_RADIUS });
    }
    for (const { x, y } of labelSpace.streets) taken.push({ x: x - GAP, y, width: 2 * GAP });
    const { covered } = useCameraStore.getState();
    // A name under a panel or cut by the edge would use up one of the few places.
    const right = size.width - covered.right;
    const bottom = size.height - covered.bottom;
    const picked: Poi[] = [];
    for (const poi of candidatesAt(cellsAt(pack.current, shot), shot.spanKm)) {
      if (picked.length >= limit) break;
      const at = project(camera, poi.unit, size.width, size.height);
      if (!at || at.y > bottom) continue;
      const box = boxOf(poi, at);
      if (box.x + box.width > right) continue;
      if (taken.some((other) => overlaps(box, other))) continue;
      taken.push(box);
      picked.push(poi);
    }
    return picked;
  };

  useSettledPick(
    () => `${version.current} ${labelSpace.boxesVersion} ${labelSpace.streetsVersion}`,
    (shot) => {
      const previous = new Map(shown.current.map((entry) => [entry.poi, entry]));
      shown.current = choose(shot).map((poi) => {
        const existing = previous.get(poi);
        previous.delete(poi);
        if (existing) return existing;
        const element = createElement(poi);
        container.current?.append(element);
        return { poi, element };
      });
      for (const { element } of previous.values()) element.remove();
    },
  );
  useShotFrame(() => {
    for (const { poi, element } of shown.current) {
      const at = project(camera, poi.unit, size.width, size.height);
      element.style.visibility = at ? 'visible' : 'hidden';
      if (at) element.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`;
    }
  });

  return null;
}

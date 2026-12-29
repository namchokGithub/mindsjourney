import { useThree } from '@react-three/fiber';
import { type RefObject, useEffect, useRef, useState } from 'react';
import type { PerspectiveCamera } from 'three';
import { type Vec3, toUnit } from '@/domain/geo';
import type { LatLng } from '@/domain/types';
import { fetchCities } from '@/places/map-files';
import { diameterOf, drawn } from './cluster-store';
import { niceDistance } from './camera-model';
import { project } from './camera-rig';
import { type LabelBox, labelSpace } from './label-space';
import { useShotFrame } from './use-shot-frame';

const MAX_LABELS = 28;
const PIXELS_PER_LABEL = 30_000;
const PICK_INTERVAL_MS = 200;
const LABEL_HEIGHT = 18;
const CHARACTER_WIDTH = 7;
/** The style of a name leaves this much space for a normal dot. */
const DOT_RADIUS = 6;
const SCALE_BAR_PIXELS = 120;
/** User places crowd each other when the view is wider than this. */
const PLACE_LABEL_SPAN_KM = 400;

export type NamedPlace = { name: string; at: LatLng; placeKey: string };
type Label = { name: string; unit: Vec3; placeKey: string | null };
export type OverlayRefs = {
  labels: RefObject<HTMLDivElement | null>;
  scaleBar: RefObject<HTMLDivElement | null>;
  scaleText: RefObject<HTMLSpanElement | null>;
  anchor: RefObject<HTMLDivElement | null>;
};

const toLabel = (name: string, at: LatLng, placeKey: string | null): Label => ({
  name,
  unit: toUnit(at.lat, at.lng),
  placeKey,
});

const moveTo = (element: HTMLElement, x: number, y: number) => {
  element.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
};

/** Places HTML over the canvas: city names, named places, the scale bar and the ring of the selected place. */
export function Overlay({
  refs,
  places,
  selected,
}: {
  refs: OverlayRefs;
  places: NamedPlace[];
  selected: LatLng | null;
}) {
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const size = useThree((state) => state.size);
  const invalidate = useThree((state) => state.invalidate);
  const [cities, setCities] = useState<Label[]>([]);
  const shown = useRef<{ label: Label; element: HTMLSpanElement }[]>([]);
  const pickedAt = useRef(0);
  /** How far the name of each place moves to the right of its dot or cluster. */
  const placeOffsets = useRef<ReadonlyMap<string, number>>(new Map());
  const offsetOf = ({ placeKey }: Label) =>
    (placeKey !== null && placeOffsets.current.get(placeKey)) || 0;
  const placeLabels = useRef<Label[]>([]);

  useEffect(() => {
    // The file is sorted by population, so the first labels are the most important ones.
    fetchCities().then(
      (list) => setCities(list.map((city) => toLabel(city.name, city, null))),
      () => setCities([]),
    );
  }, []);

  useEffect(() => {
    placeLabels.current = places.map(({ name, at, placeKey }) => toLabel(name, at, placeKey));
    pickedAt.current = 0;
    invalidate();
  }, [places, cities, selected, invalidate]);

  const pick = (spanKm: number) => {
    const taken: LabelBox[] = [...labelSpace.privateAreas];
    const picked: Label[] = [];
    // A place inside a cluster has no dot of its own, so it gets no name either.
    const absorbed = new Set<string>();
    const offsets = new Map<string, number>();
    for (const cluster of drawn.clusters) {
      if (cluster.members.length === 1) continue;
      const radius = diameterOf(cluster) / 2;
      offsets.set(cluster.place.placeKey, radius - DOT_RADIUS);
      for (const { placeKey } of cluster.members.slice(1)) absorbed.add(placeKey);
      const { lat, lng } = cluster.place.at;
      const at = project(camera, toUnit(lat, lng), size.width, size.height);
      if (at) taken.push({ x: at.x - radius, y: at.y, width: 2 * radius });
    }
    placeOffsets.current = offsets;
    const limit = Math.min(MAX_LABELS, (size.width * size.height) / PIXELS_PER_LABEL);
    const candidates = spanKm < PLACE_LABEL_SPAN_KM ? [...placeLabels.current, ...cities] : cities;
    for (const label of candidates) {
      if (picked.length >= limit) break;
      if (label.placeKey && absorbed.has(label.placeKey)) continue;
      const at = project(camera, label.unit, size.width, size.height);
      if (!at) continue;
      const offset = offsetOf(label);
      if (offset > 0) at.x += offset + DOT_RADIUS;
      const width = label.name.length * CHARACTER_WIDTH + 24;
      const collides = taken.some(
        (box) =>
          Math.abs(box.y - at.y) < LABEL_HEIGHT && at.x < box.x + box.width && box.x < at.x + width,
      );
      if (collides) continue;
      taken.push({ ...at, width });
      picked.push(label);
    }
    labelSpace.boxes = taken;
    const isSame =
      picked.length === shown.current.length &&
      picked.every((label, i) => label === shown.current[i].label);
    if (!isSame) labelSpace.boxesVersion++;
    const previous = new Map(shown.current.map((entry) => [entry.label, entry]));
    shown.current = picked.map((label) => {
      const existing = previous.get(label);
      previous.delete(label);
      if (existing) return existing;
      const element = document.createElement('span');
      element.className = label.placeKey ? 'globe-label globe-label-place' : 'globe-label';
      element.textContent = label.name;
      refs.labels.current?.append(element);
      return { label, element };
    });
    for (const { element } of previous.values()) element.remove();
  };

  useShotFrame(({ spanKm }) => {
    const now = performance.now();
    if (now - pickedAt.current > PICK_INTERVAL_MS) {
      pickedAt.current = now;
      pick(spanKm);
      // Pick once more after the last movement, because labels can enter the view during the wait.
      window.setTimeout(invalidate, PICK_INTERVAL_MS + 20);
    }
    for (const { label, element } of shown.current) {
      const at = project(camera, label.unit, size.width, size.height);
      element.style.visibility = at ? 'visible' : 'hidden';
      if (at) moveTo(element, at.x + offsetOf(label), at.y);
    }

    const kmPerPixel = spanKm / Math.min(size.width, size.height);
    const km = niceDistance(kmPerPixel * SCALE_BAR_PIXELS);
    if (refs.scaleBar.current) refs.scaleBar.current.style.width = `${km / kmPerPixel}px`;
    if (refs.scaleText.current)
      refs.scaleText.current.textContent =
        km < 1 ? `${Math.round(km * 1000)} m` : `${km.toLocaleString('en-GB')} km`;

    const card = refs.anchor.current;
    if (!card) return;
    const at =
      selected && project(camera, toUnit(selected.lat, selected.lng), size.width, size.height);
    card.style.visibility = at ? 'visible' : 'hidden';
    if (at) moveTo(card, at.x, at.y);
  });

  return null;
}

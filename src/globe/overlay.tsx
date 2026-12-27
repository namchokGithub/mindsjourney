import { useThree } from '@react-three/fiber';
import { type RefObject, useEffect, useRef, useState } from 'react';
import type { PerspectiveCamera } from 'three';
import { type Vec3, toUnit } from '@/domain/geo';
import type { LatLng } from '@/domain/types';
import { fetchCities } from '@/places/map-files';
import { niceDistance } from './camera-model';
import { project } from './camera-rig';
import { useShotFrame } from './use-shot-frame';

const MAX_LABELS = 28;
const PIXELS_PER_LABEL = 30_000;
const PICK_INTERVAL_MS = 200;
const LABEL_HEIGHT = 18;
const CHARACTER_WIDTH = 7;
const SCALE_BAR_PIXELS = 120;
/** User places crowd each other when the view is wider than this. */
const PLACE_LABEL_SPAN_KM = 400;

export type NamedPlace = { name: string; at: LatLng };
type Label = { name: string; unit: Vec3; isPlace: boolean };
export type OverlayRefs = {
  labels: RefObject<HTMLDivElement | null>;
  scaleBar: RefObject<HTMLDivElement | null>;
  scaleText: RefObject<HTMLSpanElement | null>;
  anchor: RefObject<HTMLDivElement | null>;
};

const toLabel = ({ name, at }: NamedPlace, isPlace: boolean): Label => ({
  name,
  unit: toUnit(at.lat, at.lng),
  isPlace,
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
  const placeLabels = useRef<Label[]>([]);

  useEffect(() => {
    // The file is sorted by population, so the first labels are the most important ones.
    fetchCities().then(
      (list) => setCities(list.map((city) => toLabel({ name: city.name, at: city }, false))),
      () => setCities([]),
    );
  }, []);

  useEffect(() => {
    placeLabels.current = places.map((place) => toLabel(place, true));
    pickedAt.current = 0;
    invalidate();
  }, [places, cities, selected, invalidate]);

  const pick = (spanKm: number) => {
    const taken: { x: number; y: number; width: number }[] = [];
    const picked: Label[] = [];
    const limit = Math.min(MAX_LABELS, (size.width * size.height) / PIXELS_PER_LABEL);
    const candidates = spanKm < PLACE_LABEL_SPAN_KM ? [...placeLabels.current, ...cities] : cities;
    for (const label of candidates) {
      if (picked.length >= limit) break;
      const at = project(camera, label.unit, size.width, size.height);
      if (!at) continue;
      const width = label.name.length * CHARACTER_WIDTH + 24;
      const collides = taken.some(
        (box) =>
          Math.abs(box.y - at.y) < LABEL_HEIGHT && at.x < box.x + box.width && box.x < at.x + width,
      );
      if (collides) continue;
      taken.push({ ...at, width });
      picked.push(label);
    }
    const previous = new Map(shown.current.map((entry) => [entry.label, entry]));
    shown.current = picked.map((label) => {
      const existing = previous.get(label);
      previous.delete(label);
      if (existing) return existing;
      const element = document.createElement('span');
      element.className = label.isPlace ? 'globe-label globe-label-place' : 'globe-label';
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
      if (at) moveTo(element, at.x, at.y);
    }

    const kmPerPixel = spanKm / Math.min(size.width, size.height);
    const km = niceDistance(kmPerPixel * SCALE_BAR_PIXELS);
    if (refs.scaleBar.current) refs.scaleBar.current.style.width = `${km / kmPerPixel}px`;
    if (refs.scaleText.current)
      refs.scaleText.current.textContent = `${km.toLocaleString('en-GB')} km`;

    const card = refs.anchor.current;
    if (!card) return;
    const at =
      selected && project(camera, toUnit(selected.lat, selected.lng), size.width, size.height);
    card.style.visibility = at ? 'visible' : 'hidden';
    if (at) moveTo(card, at.x, at.y);
  });

  return null;
}

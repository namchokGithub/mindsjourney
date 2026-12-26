import { create } from 'zustand';
import type { DetailLayerName } from './detail-layers';

export const MAP_STYLE_NAMES = ['dark', 'geo', 'traffic'] as const;
export type MapStyleName = (typeof MAP_STYLE_NAMES)[number];

type LineLook = { color: string; opacity: number };
export type FlatSurface = { kind: 'flat'; sea: string; land: string };
export type MapStyle = {
  /** `tint` darkens the relief so that the routes stay brighter than the ground. */
  surface: FlatSurface | { kind: 'relief'; tint: string };
  /** City names and the scale bar. */
  label: string;
  border: LineLook;
  detail: Record<DetailLayerName, LineLook>;
  routeColor: 'mode' | 'trips';
};

export const DARK_SURFACE: FlatSurface = { kind: 'flat', sea: '#050a15', land: '#111c31' };

export const MAP_STYLES: Record<MapStyleName, MapStyle> = {
  dark: {
    surface: DARK_SURFACE,
    label: '#9db1d3',
    border: { color: '#33507c', opacity: 1 },
    detail: {
      urban: { color: '#2c4570', opacity: 0.55 },
      roads: { color: '#33476b', opacity: 0.75 },
      rivers: { color: '#1e527f', opacity: 0.8 },
      provinces: { color: '#3c5179', opacity: 0.6 },
      boundaries: { color: '#5876ab', opacity: 0.9 },
      coastline: { color: '#5b83bd', opacity: 0.9 },
    },
    routeColor: 'mode',
  },
  geo: {
    surface: { kind: 'relief', tint: '#646c7c' },
    label: '#e3eaf6',
    border: { color: '#e9e4d4', opacity: 0.45 },
    detail: {
      urban: { color: '#d8cbb0', opacity: 0.35 },
      roads: { color: '#d8cbb0', opacity: 0.3 },
      rivers: { color: '#7fc0ee', opacity: 0.6 },
      provinces: { color: '#e9e4d4', opacity: 0.25 },
      boundaries: { color: '#f4efe0', opacity: 0.7 },
      coastline: { color: '#cfe6f7', opacity: 0.6 },
    },
    routeColor: 'mode',
  },
  traffic: {
    surface: { kind: 'flat', sea: '#0c1a26', land: '#20252d' },
    label: '#a9b7c9',
    border: { color: '#59636f', opacity: 1 },
    detail: {
      urban: { color: '#3b434e', opacity: 0.7 },
      roads: { color: '#8b97a6', opacity: 0.75 },
      rivers: { color: '#28506b', opacity: 0.8 },
      provinces: { color: '#4a525d', opacity: 0.6 },
      boundaries: { color: '#77828f', opacity: 0.9 },
      coastline: { color: '#4d7690', opacity: 0.9 },
    },
    routeColor: 'trips',
  },
};

const STORAGE_KEY = 'mindsjourney.map-style';

function savedStyle(): MapStyleName {
  const saved = localStorage.getItem(STORAGE_KEY);
  return MAP_STYLE_NAMES.find((name) => name === saved) ?? 'dark';
}

export const useMapStyleStore = create<{ name: MapStyleName }>(() => ({ name: savedStyle() }));

export const useMapStyle = (): MapStyle => MAP_STYLES[useMapStyleStore((state) => state.name)];

export function setMapStyle(name: MapStyleName) {
  localStorage.setItem(STORAGE_KEY, name);
  useMapStyleStore.setState({ name });
}

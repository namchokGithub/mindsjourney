import { create } from 'zustand';
import type { DetailLayerName } from './detail-layers';
import { createSavedChoice } from './saved-choice';

export const MAP_STYLE_NAMES = ['dark', 'geo', 'satellite', 'mono'] as const;
export type MapStyleName = (typeof MAP_STYLE_NAMES)[number];

type LineLook = { color: string; opacity: number };
export type FlatSurface = { kind: 'flat'; sea: string; land: string };
type PictureSurface = { kind: 'picture'; file: string; tint: string };
export type MapStyle = {
  /**
   * `file` is a picture in public/map/. `tint` darkens it so that the routes stay brighter than the
   * ground.
   */
  surface: FlatSurface | PictureSurface;
  /** How dark the unexplored ground is, from 0 to 1. Dark ground needs more to look different. */
  fog: number;
  /** City names and the scale bar. */
  label: string;
  border: LineLook;
  detail: Record<DetailLayerName, LineLook>;
  /** From the largest roads to the smallest, and the names on them. */
  street: { large: string; small: string; name: string };
};

export const DARK_SURFACE: FlatSurface = { kind: 'flat', sea: '#050a15', land: '#111c31' };

export const MAP_STYLES = {
  dark: {
    surface: DARK_SURFACE,
    fog: 0.82,
    street: { large: '#50658f', small: '#33435f', name: '#a9b8d4' },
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
  },
  geo: {
    surface: { kind: 'picture', file: 'relief.webp', tint: '#646c7c' },
    fog: 0.72,
    street: { large: '#8b8473', small: '#69665c', name: '#f3ecdc' },
    label: '#e3eaf6',
    border: { color: '#e9e4d4', opacity: 0.45 },
    // Rivers and shores are off by up to a few hundred meters, which shows on the sharp relief.
    detail: {
      urban: { color: '#d8cbb0', opacity: 0.35 },
      roads: { color: '#d8cbb0', opacity: 0.3 },
      rivers: { color: '#7fc0ee', opacity: 0.4 },
      provinces: { color: '#e9e4d4', opacity: 0.25 },
      boundaries: { color: '#f4efe0', opacity: 0.7 },
      coastline: { color: '#cfe6f7', opacity: 0.28 },
    },
  },
  satellite: {
    surface: { kind: 'picture', file: 'satellite.webp', tint: '#a4a8b0' },
    fog: 0.72,
    street: { large: '#827d70', small: '#625f57', name: '#ffffff' },
    label: '#eef3fb',
    border: { color: '#ffffff', opacity: 0.35 },
    // These lines are off by up to a few hundred meters, which shows next to the sharp pictures.
    detail: {
      urban: { color: '#e6dcc8', opacity: 0.12 },
      roads: { color: '#e6dcc8', opacity: 0.16 },
      rivers: { color: '#8cc4ee', opacity: 0.18 },
      provinces: { color: '#ffffff', opacity: 0.2 },
      boundaries: { color: '#ffffff', opacity: 0.6 },
      coastline: { color: '#d5e8f7', opacity: 0.22 },
    },
  },
  mono: {
    surface: { kind: 'flat', sea: '#080808', land: '#1b1b1b' },
    fog: 0.82,
    street: { large: '#565656', small: '#333333', name: '#b5b5b5' },
    label: '#b4b4b4',
    border: { color: '#565656', opacity: 1 },
    detail: {
      urban: { color: '#3a3a3a', opacity: 0.6 },
      roads: { color: '#4c4c4c', opacity: 0.75 },
      rivers: { color: '#3d3d3d', opacity: 0.8 },
      provinces: { color: '#444444', opacity: 0.6 },
      boundaries: { color: '#767676', opacity: 0.9 },
      coastline: { color: '#7c7c7c', opacity: 0.9 },
    },
  },
} satisfies Record<MapStyleName, MapStyle>;

export const mapStyleChoice = createSavedChoice('mindsjourney.map-style', MAP_STYLE_NAMES);
/** What the user chose. */
export const { useChoice: useMapStyleStore, choose: setMapStyle } = mapStyleChoice;

/**
 * What the globe draws. It follows the choice as soon as the surface is loaded, so that the ground,
 * the lines, and the names change together.
 */
export const useDrawnStyleStore = create(() => useMapStyleStore.getState());

export const useMapStyle = (): MapStyle => MAP_STYLES[useDrawnStyleStore((state) => state.name)];

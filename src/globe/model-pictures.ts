import { create } from 'zustand';
import type { TransportMode } from '@/domain/types';

/** Pictures of the 3D models for the panels. A mode has none until its model is drawn. */
export const useModelPictures = create<Partial<Record<TransportMode, string>>>(() => ({}));

let drawing: Promise<void> | null = null;

/** Only for users who want to see the models, because Three.js draws them. */
export function requestModelPictures() {
  drawing ??= import('./draw-models')
    .then(({ drawModels }) => drawModels((mode, url) => useModelPictures.setState({ [mode]: url })))
    // Without WebGL the panels keep their icons.
    .catch(() => {
      drawing = null;
    });
}

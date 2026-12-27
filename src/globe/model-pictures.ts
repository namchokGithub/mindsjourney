import { create } from 'zustand';
import type { TransportMode } from '@/domain/types';

/** Pictures of the 3D models for the panels. A mode has none until its model is drawn. */
export const useModelPictures = create<Partial<Record<TransportMode, string>>>(() => ({}));
/** The same models from the side, with the front to the right. For the scrubber. */
export const useSidePictures = create<Partial<Record<TransportMode, string>>>(() => ({}));

let drawing: Promise<void> | null = null;

/** Only for users who want to see the models, because Three.js draws them. */
export function requestModelPictures() {
  drawing ??= import('./draw-models')
    .then(({ drawModels }) =>
      drawModels((mode, corner, side) => {
        useModelPictures.setState({ [mode]: corner });
        useSidePictures.setState({ [mode]: side });
      }),
    )
    // Without WebGL the panels keep their icons.
    .catch(() => {
      drawing = null;
    });
}

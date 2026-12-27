import { createSavedChoice } from './saved-choice';

export const { useChoice: useStreetsStore, choose: setStreets } = createSavedChoice(
  'mindsjourney.streets',
  ['off', 'on'] as const,
);

/** How far the streets replace the coarse roads around the camera, from 0 to 1. Changes each frame. */
export const streetCover = { share: 0 };

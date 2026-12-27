import { createSavedChoice } from './saved-choice';

/** Off at first, because the icons compete with the routes of the user. */
export const { useChoice: usePoiStore, choose: setPoi } = createSavedChoice(
  'mindsjourney.places-of-interest',
  ['off', 'on'],
);

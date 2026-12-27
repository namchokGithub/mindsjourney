import { createSavedChoice } from './saved-choice';

/** The large roads come first, because they are small enough to load for everyone. */
export const STREET_CHOICES = ['main', 'all', 'off'] as const;
export type StreetChoice = (typeof STREET_CHOICES)[number];

export const streetsChoice = createSavedChoice('mindsjourney.roads', STREET_CHOICES);
export const { useChoice: useStreetsStore, choose: setStreets } = streetsChoice;

/** How far the streets replace the coarse roads around the camera, from 0 to 1. Changes each frame. */
export const streetCover = { share: 0 };

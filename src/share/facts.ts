import type { DayRange } from '@/domain/types';

/** Links hold the position in this list, so add new names only at the end. */
export const FIGURE_NAMES = ['distance', 'time', 'trips', 'places', 'days', 'countries'] as const;
export type FigureName = (typeof FIGURE_NAMES)[number];

/** Meters for the distance, minutes for the time, and otherwise a count. */
export type FigureValue = { name: FigureName; value: number };

/** What the text on a card says. The interface turns it into words. */
export type CardFacts = {
  days: DayRange;
  /** Minutes after midnight at the start and at the end. Null when the card covers several days. */
  clock: { start: number; end: number } | null;
  figures: FigureValue[];
};

import { create } from 'zustand';
import { createSavedChoice } from '@/globe/saved-choice';
import { dismissImport, useImportStore } from '@/import/store';
import { clearSelection, useViewStore } from '@/view/store';

/** Each control that a step lights up carries the name of the step in `data-tour`. */
export const TOUR_STEPS = ['play', 'globe', 'dates', 'map', 'journey'] as const;
export type TourStep = (typeof TOUR_STEPS)[number];

const { useChoice, choose } = createSavedChoice('mindsjourney.tour', ['new', 'seen']);

/** `step` is an index into `TOUR_STEPS`, or null while there is no tour. */
export const useTourStore = create<{ step: number | null }>(() => ({ step: null }));

export function startTour() {
  // It comes on its own only once, also for a user who leaves it with a reload.
  choose('seen');
  clearSelection();
  useTourStore.setState({ step: 0 });
}

export const endTour = () => useTourStore.setState({ step: null });

export function nextTourStep() {
  const { step } = useTourStore.getState();
  if (step === null) return;
  // The result of the import stands on the globe, which the second step shows.
  if (useImportStore.getState().state.status === 'done') dismissImport();
  useTourStore.setState({ step: step + 1 < TOUR_STEPS.length ? step + 1 : null });
}

/** Starts the tour with the first journey. Users who already had data can open it themselves. */
export const startTourOnFirstJourney = () =>
  useViewStore.subscribe((now, before) => {
    if (before.status === 'empty' && now.status === 'ready' && useChoice.getState().name === 'new')
      startTour();
  });

import { mergeCaps } from '@/domain/geo';
import { setFollowing, showCap } from '@/globe/camera-store';
import { type TripRange, selectTrip } from '@/view/store';
import type { Trip } from '@/view/trips';
import type { JourneyView } from '@/view/types';

/** Selects a trip and moves the camera so that all of it fits. */
export function showTrip(view: JourneyView, trip: Trip) {
  selectTrip(trip);
  frameTrip(view, trip);
}

/** Moves the camera so that all of the trip fits. */
export function frameTrip(view: JourneyView, trip: TripRange) {
  setFollowing(false);
  showCap(
    view.items
      .slice(trip.first, trip.last + 1)
      .map((item) => item.cap)
      .reduce(mergeCaps),
  );
}

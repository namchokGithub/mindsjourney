import { mergeCaps } from '@/domain/geo';
import { setFollowing, showCap } from '@/globe/camera-store';
import { selectTrip } from '@/view/store';
import type { Trip } from '@/view/trips';
import type { JourneyView } from '@/view/types';

/** Selects a trip and moves the camera so that all of it fits. */
export function showTrip(view: JourneyView, trip: Trip) {
  selectTrip(trip);
  setFollowing(false);
  showCap(
    view.items
      .slice(trip.first, trip.last + 1)
      .map((item) => item.cap)
      .reduce(mergeCaps),
  );
}

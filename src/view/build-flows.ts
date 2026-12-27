import { findTrips, pairOf } from './trips';
import type { Flow, JourneyItem, PlaceSummary } from './types';

/** More curves would hide each other. */
export const MAX_FLOWS = 30;

/**
 * Counts the trips between each pair of places, in both directions together, and returns the most
 * frequent pairs first.
 */
export function buildFlows(items: JourneyItem[], places: PlaceSummary[]): Flow[] {
  const placeOf = new Map(places.map((place) => [place.placeKey, place]));
  const flows = new Map<string, Flow>();
  for (const trip of findTrips(items)) {
    const pair = pairOf(trip);
    if (!pair) continue;
    const flow = flows.get(pair);
    if (flow) {
      flow.trips++;
      continue;
    }
    // The more visited place comes first, so that lists do not seem to show a direction.
    const [from, to] = [placeOf.get(trip.from.placeKey!)!, placeOf.get(trip.to.placeKey!)!].sort(
      (a, b) => b.visits - a.visits || (a.placeKey < b.placeKey ? -1 : 1),
    );
    flows.set(pair, { from, to, trips: 1 });
  }
  return [...flows.values()].sort((a, b) => b.trips - a.trips).slice(0, MAX_FLOWS);
}

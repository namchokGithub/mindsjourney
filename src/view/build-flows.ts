import type { Flow, JourneyItem, PlaceSummary } from './types';

/** More curves would hide each other. */
export const MAX_FLOWS = 30;

/**
 * Counts the trips between each pair of places, in both directions together, and returns the most
 * frequent pairs first. All legs between two visits are one trip, so a change of trains does not
 * split it. A trip counts only when its legs start and end at the two visits, because after a gap in
 * the data nobody knows how the user got there.
 */
export function buildFlows(items: JourneyItem[], places: PlaceSummary[]): Flow[] {
  const placeOf = new Map(places.map((place) => [place.placeKey, place]));
  const flows = new Map<string, Flow>();
  let previous = -1;
  items.forEach((item, i) => {
    if (item.kind !== 'visit') return;
    const first = items[previous + 1];
    const last = items[i - 1];
    const start = items[previous];
    previous = i;
    if (start?.kind !== 'visit' || first.kind !== 'leg' || last.kind !== 'leg') return;
    if (first.from.placeKey !== start.placeKey || last.to.placeKey !== item.placeKey) return;
    if (start.placeKey === item.placeKey) return;
    // The more visited place comes first, so that lists do not seem to show a direction.
    const [from, to] = [placeOf.get(start.placeKey)!, placeOf.get(item.placeKey)!].sort(
      (a, b) => b.visits - a.visits || (a.placeKey < b.placeKey ? -1 : 1),
    );
    const key = JSON.stringify([from.placeKey, to.placeKey]);
    const flow = flows.get(key);
    if (flow) flow.trips++;
    else flows.set(key, { from, to, trips: 1 });
  });
  return [...flows.values()].sort((a, b) => b.trips - a.trips).slice(0, MAX_FLOWS);
}

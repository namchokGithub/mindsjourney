import type { EpochMs } from '@/domain/types';
import type { JourneyItem, LegEnd } from './types';

/** All legs between two visits, so a change of trains does not split a trip. */
export type Trip = {
  /** First and last leg, as indexes into the items of the view. */
  first: number;
  last: number;
  from: LegEnd;
  to: LegEnd;
  start: EpochMs;
  end: EpochMs;
  utcOffsetMinutes: number;
  distanceMeters: number;
};

/** The trip that the leg at `index` belongs to, or null when the item is a visit. */
export function tripAt(items: JourneyItem[], index: number): Trip | null {
  if (items[index]?.kind !== 'leg') return null;
  let first = index;
  let last = index;
  while (items[first - 1]?.kind === 'leg') first--;
  while (items[last + 1]?.kind === 'leg') last++;
  const legs = items.slice(first, last + 1).filter((item) => item.kind === 'leg');
  return {
    first,
    last,
    from: legs[0].from,
    to: legs[legs.length - 1].to,
    start: legs[0].start,
    end: legs.reduce((end, leg) => Math.max(end, leg.end), -Infinity),
    utcOffsetMinutes: legs[0].utcOffsetMinutes,
    distanceMeters: legs.reduce((sum, leg) => sum + leg.distanceMeters, 0),
  };
}

export function findTrips(items: JourneyItem[]): Trip[] {
  const trips: Trip[] = [];
  for (let i = 0; i < items.length; i++) {
    const trip = tripAt(items, i);
    if (!trip) continue;
    trips.push(trip);
    i = trip.last;
  }
  return trips;
}

/**
 * Identifies the two places that a trip joins, in either direction. Null when an end is unknown,
 * because after a gap in the data nobody knows how the user got there, and for a round trip.
 */
export function pairOf({ from, to }: Pick<Trip, 'from' | 'to'>): string | null {
  if (!from.placeKey || !to.placeKey || from.placeKey === to.placeKey) return null;
  return JSON.stringify([from.placeKey, to.placeKey].sort());
}

/** The trips that join the same two places as `trip`, in both directions, newest first. */
export function sameTrips(items: JourneyItem[], trip: Pick<Trip, 'from' | 'to'>): Trip[] {
  const pair = pairOf(trip);
  if (!pair) return [];
  return findTrips(items)
    .filter((other) => pairOf(other) === pair)
    .reverse();
}

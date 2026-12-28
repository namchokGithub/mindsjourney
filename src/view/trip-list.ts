import { localDay } from '@/domain/time';
import type { TransportMode } from '@/domain/types';
import { type Trip, findTrips } from './trips';
import type { JourneyItem } from './types';

export const TRIP_ORDERS = ['newest', 'longest'] as const;
export type TripOrder = (typeof TRIP_ORDERS)[number];

export type ListedTrip = Trip & {
  /** Local day of the start. */
  day: number;
  /** Each mode once. The one with the most distance comes first. */
  modes: TransportMode[];
};

/** All trips in the order of time. */
export function listTrips(items: JourneyItem[]): ListedTrip[] {
  return findTrips(items).map((trip) => {
    const meters = new Map<TransportMode, number>();
    for (const item of items.slice(trip.first, trip.last + 1))
      if (item.kind === 'leg')
        meters.set(item.mode, (meters.get(item.mode) ?? 0) + item.distanceMeters);
    return {
      ...trip,
      day: localDay(trip.start, trip.utcOffsetMinutes),
      modes: [...meters].sort((a, b) => b[1] - a[1]).map(([mode]) => mode),
    };
  });
}

/** How many trips use each mode, the most used one first. A trip counts for each of its modes. */
export function countModes(trips: ListedTrip[]): { mode: TransportMode; trips: number }[] {
  const counts = new Map<TransportMode, number>();
  for (const { modes } of trips)
    for (const mode of modes) counts.set(mode, (counts.get(mode) ?? 0) + 1);
  return [...counts].map(([mode, trips]) => ({ mode, trips })).sort((a, b) => b.trips - a.trips);
}

export const sortTrips = (trips: ListedTrip[], order: TripOrder): ListedTrip[] =>
  order === 'newest'
    ? [...trips].reverse()
    : [...trips].sort((a, b) => b.distanceMeters - a.distanceMeters || b.start - a.start);

/** Neighbors of the same day together. */
export function groupByDay(trips: ListedTrip[]): { day: number; trips: ListedTrip[] }[] {
  const groups: { day: number; trips: ListedTrip[] }[] = [];
  for (const trip of trips) {
    const last = groups.at(-1);
    if (last?.day === trip.day) last.trips.push(trip);
    else groups.push({ day: trip.day, trips: [trip] });
  }
  return groups;
}

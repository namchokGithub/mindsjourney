import type { JourneyItem, JourneyView } from './types';

type VisitItem = Extract<JourneyItem, { kind: 'visit' }>;

/** One visit to a place, with its position in the playback. */
export type HistoryEntry = Pick<VisitItem, 'start' | 'end' | 'utcOffsetMinutes'> & {
  itemIndex: number;
  /** The middle of the visit, in seconds of playback. */
  seconds: number;
};

/** The visits to a place in the date range, newest first. */
export function placeHistory(
  { items, schedule }: Pick<JourneyView, 'items' | 'schedule'>,
  placeKey: string,
): HistoryEntry[] {
  return items
    .flatMap((item, itemIndex) => {
      if (item.kind !== 'visit' || item.placeKey !== placeKey) return [];
      const { start, end, utcOffsetMinutes } = item;
      const seconds = (schedule.seconds[itemIndex] + schedule.seconds[itemIndex + 1]) / 2;
      return [{ start, end, utcOffsetMinutes, itemIndex, seconds }];
    })
    .reverse();
}

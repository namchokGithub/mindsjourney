import { itemAt } from '@/timeline/build-schedule';
import type { JourneyView } from './types';

/**
 * Finds the item under the pointer. Visits are only a few pixels wide, so a pointer within `reach`
 * seconds of one picks it. The middle half of a trip always picks the trip.
 */
export function pickItem(
  { schedule, items }: Pick<JourneyView, 'schedule' | 'items'>,
  seconds: number,
  reach: number,
): { index: number; seconds: number } | null {
  const index = itemAt(schedule, seconds);
  if (index < 0) return null;
  if (items[index].kind === 'visit') return { index, seconds };
  const [start, end] = [schedule.seconds[index], schedule.seconds[index + 1]];
  const limit = Math.min(reach, (end - start) / 4);
  const middleOf = (i: number) => (schedule.seconds[i] + schedule.seconds[i + 1]) / 2;
  if (seconds - start < limit && items[index - 1]?.kind === 'visit')
    return { index: index - 1, seconds: middleOf(index - 1) };
  if (end - seconds < limit && items[index + 1]?.kind === 'visit')
    return { index: index + 1, seconds: middleOf(index + 1) };
  return { index, seconds };
}

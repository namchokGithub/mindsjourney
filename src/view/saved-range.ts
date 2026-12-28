import type { DayRange } from '@/domain/types';

const KEY = 'mindsjourney.dates';

/** The dates that the globe showed last, or null for the default ones. */
export function readSavedRange(): DayRange | null {
  const [fromDay, toDay] = (localStorage.getItem(KEY) ?? '').split(' ').map(Number);
  return Number.isInteger(fromDay) && Number.isInteger(toDay) && fromDay <= toDay
    ? { fromDay, toDay }
    : null;
}

export function saveRange(range: DayRange | null) {
  if (range) localStorage.setItem(KEY, `${range.fromDay} ${range.toDay}`);
  else localStorage.removeItem(KEY);
}

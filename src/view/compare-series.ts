import { clipRanges } from '@/domain/day-ranges';
import { addMonths } from '@/domain/time';
import type { DayRange } from '@/domain/types';
import type { JourneyDay } from '@/statistics/journey-days';

/** All of them add up, so that a week or a running total means something. */
export const COMPARE_METRICS = ['meters', 'travelDays', 'newPlaces'] as const;
export type CompareMetric = (typeof COMPARE_METRICS)[number];

export type CompareStep = 'day' | 'week' | 'month';

/** The days of one step, and their value. Null where the timeline has not begun or is over. */
export type ComparePoint = DayRange & { value: number | null };

export type CompareSeries = {
  step: CompareStep;
  /** For each period one point per step from its first day. The longer period has more. */
  lines: ComparePoint[][];
};

/** More points than this make a line too restless to read. */
const MAX_DAYS = 62;
const MAX_WEEKS = 54;

const valueOf = (day: JourneyDay, metric: CompareMetric) =>
  metric === 'travelDays' ? Number(day.meters > 0) : day[metric];

function stepsOf({ fromDay, toDay }: DayRange, step: CompareStep): DayRange[] {
  const startOf = (i: number) =>
    step === 'month' ? addMonths(fromDay, i) : fromDay + i * (step === 'week' ? 7 : 1);
  const steps: DayRange[] = [];
  for (let i = 0; startOf(i) <= toDay; i++)
    steps.push({ fromDay: startOf(i), toDay: Math.min(toDay, startOf(i + 1) - 1) });
  return steps;
}

export function buildSeries(
  days: JourneyDay[],
  ranges: DayRange[],
  extent: DayRange,
  metric: CompareMetric,
  isRunning: boolean,
): CompareSeries {
  const longest = Math.max(...ranges.map(({ fromDay, toDay }) => toDay - fromDay + 1));
  let step: CompareStep = 'month';
  if (longest <= MAX_DAYS) step = 'day';
  else if (longest <= MAX_WEEKS * 7) step = 'week';
  const values = new Map(days.map((day) => [day.day, valueOf(day, metric)]));
  const lines = ranges.map((range) => {
    let total = 0;
    return stepsOf(range, step).map((days) => {
      if (clipRanges([days], extent).length === 0) return { ...days, value: null };
      let value = 0;
      for (let day = days.fromDay; day <= days.toDay; day++) value += values.get(day) ?? 0;
      total += value;
      return { ...days, value: isRunning ? total : value };
    });
  });
  return { step, lines };
}

/** Round numbers from 0 to at least `max`. All values are whole, so no step is below 1. */
export function niceTicks(max: number, count: number): number[] {
  const raw = Math.max(1, max / count);
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((factor) => factor * power).find((step) => step >= raw)!;
  return Array.from({ length: Math.max(1, Math.ceil(max / step)) + 1 }, (_, i) => i * step);
}

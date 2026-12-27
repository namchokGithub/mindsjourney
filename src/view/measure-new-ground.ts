import { localDay } from '@/domain/time';
import type { DayRange, Timeline, TransportMode } from '@/domain/types';
import { type PointTrack, buildLegs } from '@/timeline/build-legs';
import { findGround, measureKm2 } from './build-explored';
import { buildSegments } from './build-segments';

/** Two recordings of the same road are never equal. The difference is not new ground. */
const TOLERANCE_KM = 0.25;

/**
 * Area that the user explored in the date range and had not been to before it, or null when there is
 * no earlier data. It reads the whole history, so it takes much longer than a view.
 *
 * Trips and stays in the range add to the reach of the earlier ones. Otherwise a road that the user
 * takes more often now would look new at both sides. A hidden transport mode finds no new ground,
 * but the ground it reached before the range is known.
 */
export function measureNewGround(
  timeline: Timeline,
  track: PointTrack,
  range: DayRange,
  hiddenModes: TransportMode[],
): number | null {
  const dayOf = (record: { start: number; utcOffsetMinutes: number }) =>
    localDay(record.start, record.utcOffsetMinutes);
  const activities = timeline.activities.filter((activity) => {
    const day = dayOf(activity);
    return day < range.fromDay || (day <= range.toDay && !hiddenModes.includes(activity.mode));
  });
  const visits = timeline.visits.filter(
    (visit) => visit.level === 0 && dayOf(visit) <= range.toDay,
  );
  const isEarlier = [...activities, ...visits].map((record) => dayOf(record) < range.fromDay);
  if (!isEarlier.includes(true)) return null;

  const { recorded } = buildSegments(
    buildLegs(activities, track),
    activities.map((_, i) => i),
  );
  const items = [
    ...activities.map(({ start, end, from, to }) => ({
      kind: 'leg' as const,
      start,
      end,
      from: { at: from },
      to: { at: to },
    })),
    ...visits.map(({ placeKey, start, end }) => ({ kind: 'visit' as const, placeKey, start, end })),
  ];
  const now = findGround(recorded, items, visits, (i) => !isEarlier[i]).merged;
  const earlier = findGround(recorded, items, visits, (i) => isEarlier[i]).merged;
  return measureKm2(
    now,
    earlier.map((line) => ({
      ...line,
      radiiKm: [line.radiiKm[0] + TOLERANCE_KM, line.radiiKm[1] + TOLERANCE_KM],
    })),
  );
}

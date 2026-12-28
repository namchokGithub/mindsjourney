import { describe, expect, it } from 'vitest';
import { HOUR, makeActivity, makeBlock, makeDataset, makeVisit, T0 } from '@/test-support';
import { localDay } from '@/domain/time';
import { buildLegs, buildTrack } from './build-legs';
import { buildSchedule, durationOf, itemAt, toPlayhead, toTimelineTime } from './build-schedule';
import { findConflicts, findOverlaps } from './find-conflicts';
import { resolveTimeline } from './resolve-timeline';
import { summarizeImport } from './summarize-import';

const DAY = localDay(T0, 0);

describe('resolveTimeline', () => {
  const older = makeDataset('older', T0 + 10 * HOUR);
  const newer = makeDataset('newer', T0 + 20 * HOUR);
  const resolve = (visits: ReturnType<typeof makeVisit>[]) =>
    resolveTimeline([older, newer], { visits, activities: [], pathBlocks: [] }).visits.map(
      (v) => v.id,
    );

  it('keeps the revision from the newer export', () => {
    const before = makeVisit({
      id: 'before',
      datasetIds: ['older'],
      start: T0,
      end: T0 + 2 * HOUR,
    });
    const after = makeVisit({
      id: 'after',
      datasetIds: ['newer'],
      start: T0 + 60_000,
      end: T0 + 2 * HOUR,
    });
    expect(resolve([before, after])).toEqual(['after']);
    expect(resolve([after, before])).toEqual(['after']);
  });

  it('keeps history that only the older export has', () => {
    const early = makeVisit({ id: 'early', datasetIds: ['older'], start: T0 });
    const next = makeVisit({ id: 'next', datasetIds: ['newer'], start: T0 + HOUR });
    expect(resolve([next, early])).toEqual(['early', 'next']);
  });

  it('finds a long newer visit that started far earlier', () => {
    const long = makeVisit({ id: 'long', datasetIds: ['newer'], start: T0, end: T0 + 9 * HOUR });
    const short = makeVisit({ id: 'short', datasetIds: ['newer'], start: T0 + 9 * HOUR });
    const inside = makeVisit({ id: 'inside', datasetIds: ['older'], start: T0 + 8 * HOUR });
    expect(resolve([long, short, inside])).toEqual(['long', 'short']);
  });

  it('keeps overlaps inside one export, and nested visits of an older export of it', () => {
    const outer = makeVisit({ id: 'outer', datasetIds: ['newer', 'older'] });
    const nested = makeVisit({ id: 'nested', datasetIds: ['older'], level: 1 });
    expect(resolve([outer, nested]).sort()).toEqual(['nested', 'outer']);
    expect(resolve([{ ...outer, datasetIds: ['newer'] }, nested])).toEqual(['outer']);
  });

  /** Another phone: the same days, but each trip half an hour later and somewhere else. */
  const makeFile = (id: string, delay: number, hours: number[]) => ({
    visits: hours.map((hour) =>
      makeVisit({
        id: `${id}-v${hour}`,
        datasetIds: [id],
        start: T0 + (hour + delay) * HOUR,
        placeKey: id,
      }),
    ),
    activities: hours.map((hour) =>
      makeActivity({
        id: `${id}-a${hour}`,
        datasetIds: [id],
        start: T0 + (hour + delay + 1) * HOUR,
      }),
    ),
    pathBlocks: hours.map((hour) =>
      makeBlock(
        [10, 40, 70, 100].map((minute) => [(hour + delay) * 60 + minute, 1, 1]),
        {
          id: `${id}-p${hour}`,
          start: T0 + (hour + delay) * HOUR,
          end: T0 + (hour + delay + 2) * HOUR,
          datasetIds: [id],
        },
      ),
    ),
  });
  const ids = (records: { id: string }[]) => records.map(({ id }) => id);

  it('takes each moment from one of two different files', () => {
    const [a, b] = [makeFile('newer', 0, [0, 2, 4]), makeFile('older', 0.5, [0, 2, 4, 20])];
    const both = {
      visits: [...a.visits, ...b.visits],
      activities: [...a.activities, ...b.activities],
      pathBlocks: [...a.pathBlocks, ...b.pathBlocks],
    };
    const merged = resolveTimeline([older, newer], both);
    expect(ids(merged.visits)).toEqual(['newer-v0', 'newer-v2', 'newer-v4', 'older-v20']);
    expect(ids(merged.activities).slice(0, 3)).toEqual(['newer-a0', 'newer-a2', 'newer-a4']);
    // The last block of the older file reaches past the end of the newer one.
    expect(merged.pathBlocks.map(({ id, times }) => [id, times.length])).toEqual([
      ['newer-p0', 4],
      ['newer-p2', 4],
      ['newer-p4', 4],
      ['older-p4', 1],
      ['older-p20', 4],
    ]);
    // Half of the first visit is before the other file starts, so it stays.
    const chosen = resolveTimeline([{ ...older, priority: 1 }, newer], both);
    expect(ids(chosen.visits)).toEqual([
      'newer-v0',
      'older-v0',
      'older-v2',
      'older-v4',
      'older-v20',
    ]);
  });

  it('uses the other file on the days that the user chose', () => {
    // The newer file stays at one place for three days, and the older one travels.
    const stay = makeVisit({ id: 'stay', datasetIds: ['newer'], start: T0, end: T0 + 72 * HOUR });
    const trips = makeFile('older', 0, [0, 6, 12, 24, 30, 36, 42, 50, 56, 62, 68]);
    const all = { ...trips, visits: [stay, ...trips.visits] };
    expect(resolveTimeline([older, newer], all).activities).toEqual([]);
    const days = [{ fromDay: DAY + 1, toDay: DAY + 1 }];
    const merged = resolveTimeline([{ ...older, days }, newer], all);
    const dayOf = ({ start }: { start: number }) => localDay(start, 0);
    expect(merged.activities.length).toBeGreaterThan(2);
    expect(new Set(merged.activities.map(dayOf))).toEqual(new Set([DAY + 1]));
    expect(new Set(merged.pathBlocks.map(dayOf))).toEqual(new Set([DAY + 1]));
    const midnight = (day: number) => day * 24 * HOUR;
    const stays = merged.visits.filter(({ placeKey }) => placeKey === stay.placeKey);
    expect(stays.map(({ start, end }) => [start, end])).toEqual([
      [T0, midnight(DAY + 1)],
      [midnight(DAY + 2), T0 + 72 * HOUR],
    ]);
    expect(new Set(ids(merged.visits)).size).toBe(merged.visits.length);
    // The other way round, a part of the long visit takes the day, and the trips keep the rest.
    const swapped = resolveTimeline(
      [
        { ...older, priority: 1 },
        { ...newer, days },
      ],
      all,
    );
    expect(swapped.activities.map(dayOf)).not.toContain(DAY + 1);
    expect(swapped.visits.find(({ id }) => id === 'stay')).toMatchObject({
      start: midnight(DAY + 1),
      end: midnight(DAY + 2),
    });
    // A visit across the edge of chosen days stays in one piece when nothing takes its place.
    const alone = { visits: [stay], activities: [], pathBlocks: [] };
    expect(resolveTimeline([older, { ...newer, days }], alone).visits).toEqual([stay]);
  });

  it('asks about another file for the same time, but not about a newer export', () => {
    const hours = Array.from({ length: 20 }, (_, i) => i * 2);
    const stored = makeFile('older', 0, hours);
    const other = makeFile('newer', 0.5, hours);
    expect(findConflicts(other, [older], stored)).toMatchObject([
      { dataset: older, differing: 78, range: { fromDay: DAY, toDay: DAY + 1 } },
    ]);
    const both = {
      visits: [...stored.visits, ...other.visits],
      activities: [...stored.activities, ...other.activities],
    };
    expect(findOverlaps([older, newer], both)).toMatchObject([
      { ids: ['older', 'newer'], differing: 78 },
    ]);
    // The same records, a revised one, and a later day.
    const next = makeFile('older', 0, [...hours, 60]);
    next.activities[3] = { ...next.activities[3], id: 'revised' };
    expect(findConflicts(next, [older], stored)).toEqual([]);
    expect(summarizeImport(next, [older], stored)).toEqual({
      newTrips: 1,
      updatedTrips: 1,
      duplicates: 39,
      newPlaces: 0,
      conflicts: 0,
    });
    // Records in conflict count as such only, until the other file goes.
    const none = { newTrips: 0, updatedTrips: 0, duplicates: 0, newPlaces: 0 };
    expect(summarizeImport(other, [older], stored)).toMatchObject({ newTrips: 1, conflicts: 78 });
    expect(summarizeImport(other, [older], stored, ['older'])).toEqual({
      ...none,
      newTrips: 20,
      newPlaces: 1,
      conflicts: 0,
    });
    // Another year.
    expect(findConflicts(makeFile('newer', 9000, hours), [older], stored)).toEqual([]);
  });
});

describe('buildLegs', () => {
  const kinds = (
    activity: ReturnType<typeof makeActivity>,
    blocks: ReturnType<typeof makeBlock>[],
  ) => buildLegs([activity], buildTrack(blocks))[0].stretches.map((s) => [s.kind, s.times.length]);

  it('estimates a leg without points', () => {
    expect(kinds(makeActivity(), [])).toEqual([['estimated', 2]]);
    expect(kinds(makeActivity(), [makeBlock([[90, 13.8, 100.5]])])).toEqual([['estimated', 2]]);
  });

  it('records a leg with points and includes its ends', () => {
    const [leg] = buildLegs([makeActivity()], buildTrack([makeBlock([[30, 13.8, 100.55]])]));
    expect(leg.stretches).toHaveLength(1);
    expect(leg.stretches[0].kind).toBe('recorded');
    expect([...leg.stretches[0].coords]).toEqual([13.75, 100.5, 13.8, 100.55, 13.85, 100.6]);
  });

  it('marks a long and distant gap as estimated and shares its end points', () => {
    const block = makeBlock([
      [5, 13.76, 100.51],
      [50, 13.84, 100.59],
    ]);
    expect(kinds(makeActivity(), [block])).toEqual([
      ['recorded', 2],
      ['estimated', 2],
      ['recorded', 2],
    ]);
  });

  it('does not mark a long gap without movement', () => {
    const block = makeBlock([
      [5, 13.76, 100.51],
      [50, 13.7601, 100.51],
    ]);
    expect(kinds(makeActivity(), [block])).toEqual([['recorded', 4]]);
  });

  it('keeps both points that share a minute, in file order', () => {
    const block = makeBlock([
      [10, 13.8, 100.5],
      [10, 13.7, 100.6],
    ]);
    const [leg] = buildLegs([makeActivity()], buildTrack([block]));
    expect([...leg.stretches[0].coords].slice(2, 6)).toEqual([13.8, 100.5, 13.7, 100.6]);
  });

  it('sorts points from overlapping blocks', () => {
    const track = buildTrack([
      makeBlock([
        [10, 1, 1],
        [30, 3, 3],
      ]),
      makeBlock([[20, 2, 2]]),
    ]);
    expect([...track.lats]).toEqual([1, 2, 3]);
  });
});

describe('schedule', () => {
  const items = [
    { kind: 'visit' as const, start: T0, end: T0 + HOUR, distanceMeters: 0 },
    { kind: 'leg' as const, start: T0 + HOUR, end: T0 + 2 * HOUR, distanceMeters: 0 },
    { kind: 'leg' as const, start: T0 + 5 * HOUR, end: T0 + 9 * HOUR, distanceMeters: 9e6 },
  ];
  const schedule = buildSchedule(items);

  it('gives visits 0.3 seconds and legs between 0.6 and 4 seconds', () => {
    expect([...schedule.seconds].map((s) => Number(s.toFixed(3)))).toEqual([0, 0.3, 0.9, 4.9]);
    expect(durationOf(schedule)).toBeCloseTo(4.9);
  });

  it('converts to timeline time and back', () => {
    expect(toTimelineTime(schedule, 0)).toBe(T0);
    expect(toTimelineTime(schedule, 2.9)).toBeCloseTo(T0 + 7 * HOUR, -1);
    expect(toTimelineTime(schedule, 99)).toBe(T0 + 9 * HOUR);
    for (const seconds of [0, 0.1, 0.5, 1.7, 4.9]) {
      expect(toPlayhead(schedule, toTimelineTime(schedule, seconds))).toBeCloseTo(seconds, 5);
    }
  });

  it('skips idle time between items', () => {
    expect(toPlayhead(schedule, T0 + 3 * HOUR)).toBeCloseTo(0.9);
    expect(toPlayhead(schedule, T0 - HOUR)).toBe(0);
  });

  it('handles an empty range and a single visit', () => {
    const empty = buildSchedule([]);
    expect([durationOf(empty), itemAt(empty, 0), toPlayhead(empty, T0)]).toEqual([0, -1, 0]);
    const single = buildSchedule([items[0]]);
    expect(durationOf(single)).toBeCloseTo(0.3);
    expect(toTimelineTime(single, 0.15)).toBeCloseTo(T0 + HOUR / 2, -1);
  });

  it('never runs backwards when items overlap', () => {
    const overlapping = buildSchedule([
      { ...items[0], end: T0 + 4 * HOUR },
      { ...items[1] },
      { ...items[2], start: T0 + 3 * HOUR },
    ]);
    let previous = 0;
    for (let s = 0; s <= durationOf(overlapping); s += 0.05) {
      const time = toTimelineTime(overlapping, s);
      expect(time).toBeGreaterThanOrEqual(previous);
      previous = time;
    }
  });
});

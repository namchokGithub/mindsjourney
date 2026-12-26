import { describe, expect, it } from 'vitest';
import { HOUR, makeActivity, makeBlock, makeDataset, makeVisit, T0 } from '@/test-support';
import { buildLegs, buildTrack } from './build-legs';
import { buildSchedule, durationOf, itemAt, toPlayhead, toTimelineTime } from './build-schedule';
import { resolveTimeline } from './resolve-timeline';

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

  it('keeps overlaps inside one export and nested visits', () => {
    const outer = makeVisit({ id: 'outer', datasetIds: ['newer'] });
    const nested = makeVisit({ id: 'nested', datasetIds: ['older'], level: 1 });
    expect(resolve([outer, nested]).sort()).toEqual(['nested', 'outer']);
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

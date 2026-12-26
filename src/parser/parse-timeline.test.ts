import { describe, expect, it } from 'vitest';
import { parseTimeline } from './parse-timeline';

async function* chunksOf(text: string, size = 64) {
  const bytes = new TextEncoder().encode(text);
  for (let i = 0; i < bytes.length; i += size) yield bytes.subarray(i, i + size);
}
const parse = (value: unknown, size?: number) =>
  parseTimeline(chunksOf(typeof value === 'string' ? value : JSON.stringify(value), size));

const span = {
  startTime: '2024-04-03T08:00:00.000+07:00',
  endTime: '2024-04-03T09:00:00.000+07:00',
};
const START = Date.parse('2024-04-03T01:00:00Z');

const androidVisit = {
  ...span,
  startTimeTimezoneUtcOffsetMinutes: 540,
  visit: {
    hierarchyLevel: 0,
    probability: 0.9,
    topCandidate: {
      placeId: 'place-1',
      semanticType: 'INFERRED_HOME',
      probability: 0.5,
      placeLocation: { latLng: '-33.8688000°, 151.2093000°' },
    },
  },
};
const androidActivity = {
  ...span,
  activity: {
    start: { latLng: '13.7°, 100.5°' },
    end: { latLng: '13.8°, -100.6°' },
    distanceMeters: 7800.5,
    topCandidate: { type: 'IN_PASSENGER_VEHICLE', probability: 0 },
  },
};
const androidPath = {
  ...span,
  timelinePath: [
    { point: '13.7°, 100.5°', time: '2024-04-03T08:05:00.000+07:00' },
    { point: '13.8°, 100.6°', time: '2024-04-03T08:05:00.000+07:00' },
  ],
};

describe('Android export', () => {
  it('reads visits, activities and paths', async () => {
    const result = await parse({
      semanticSegments: [androidVisit, androidActivity, androidPath],
      rawSignals: [],
    });
    expect(result.source).toBe('android');
    expect(result.skipped).toBe(0);
    expect(result.visits[0]).toMatchObject({
      start: START,
      end: START + 3_600_000,
      at: { lat: -33.8688, lng: 151.2093 },
      placeKey: 'place-1',
      kind: 'home',
      level: 0,
      utcOffsetMinutes: 540,
    });
    expect(result.activities[0]).toMatchObject({
      from: { lat: 13.7, lng: 100.5 },
      to: { lat: 13.8, lng: -100.6 },
      mode: 'car',
      distanceMeters: 7800.5,
      utcOffsetMinutes: 420,
    });
    expect([...result.pathBlocks[0].lats]).toEqual([13.7, 13.8]);
    expect(result.pathBlocks[0].times[0]).toBe(START + 300_000);
  });

  it('gives the same result for any chunk size', async () => {
    const file = { semanticSegments: [androidVisit, androidActivity, androidPath] };
    expect(await parse(file, 1)).toEqual(await parse(file, 100_000));
  });

  it('never outputs rawSignals', async () => {
    const result = await parse({
      rawSignals: [{ wifiScan: { devicesRecords: [{ mac: 123456789 }] } }, androidVisit],
      semanticSegments: [androidVisit],
    });
    expect(result.visits).toHaveLength(1);
    expect(JSON.stringify(result)).not.toContain('123456789');
  });

  it('skips malformed segments, counts them, and keeps the rest', async () => {
    const result = await parse({
      semanticSegments: [
        { ...androidVisit, startTime: 'yesterday' },
        { ...androidActivity, activity: { start: {}, end: {} } },
        { ...span, visit: null },
        { ...span, startTime: span.endTime, endTime: span.startTime, timelinePath: [] },
        { ...span, timelineMemory: {} },
        androidVisit,
      ],
    });
    expect(result.visits).toHaveLength(1);
    expect(result.skipped).toBe(4);
  });

  it('keeps activities with an unknown type', async () => {
    const segment = structuredClone(androidActivity);
    segment.activity.topCandidate.type = 'IN_HOVERCRAFT';
    expect((await parse({ semanticSegments: [segment] })).activities[0].mode).toBe('other');
  });
});

describe('iOS export', () => {
  it('reads numbers as text, geo coordinates and minute offsets', async () => {
    const result = await parse([
      {
        ...span,
        visit: {
          hierarchyLevel: '1',
          topCandidate: {
            placeID: 'place-2',
            semanticType: 'Work',
            placeLocation: 'geo:51.5,-0.12',
          },
        },
      },
      {
        ...span,
        activity: {
          start: 'geo:51.5,-0.12',
          end: 'geo:51.6,-0.13',
          distanceMeters: '900.5',
          topCandidate: { type: 'in subway' },
        },
      },
      { ...span, activity: { start: 'geo:1,1', end: 'geo:1,2', topCandidate: { type: 'in_bus' } } },
      {
        ...span,
        timelinePath: [{ point: 'geo:51.5,-0.12', durationMinutesOffsetFromStartTime: '9' }],
      },
    ]);
    expect(result.source).toBe('ios');
    expect(result.visits[0]).toMatchObject({
      level: 1,
      kind: 'work',
      placeKey: 'place-2',
      at: { lat: 51.5, lng: -0.12 },
      utcOffsetMinutes: 420,
    });
    expect(result.activities.map((activity) => [activity.mode, activity.distanceMeters])).toEqual([
      ['subway', 900.5],
      ['bus', 0],
    ]);
    expect(result.pathBlocks[0].times[0]).toBe(START + 9 * 60_000);
  });
});

describe('files that cannot be imported', () => {
  const codeOf = (value: unknown) =>
    parse(value).then(
      () => 'imported',
      (error) => error.code,
    );

  it.each([
    [
      'a file cut inside a segment',
      JSON.stringify({ semanticSegments: [androidVisit, androidVisit] }).slice(0, -90),
      'incomplete',
    ],
    [
      'a file cut after a segment',
      `{"semanticSegments":[${JSON.stringify(androidVisit)}`,
      'incomplete',
    ],
    ['old monthly Takeout', { timelineObjects: [{ placeVisit: {} }] }, 'legacy'],
    ['old Records.json', { locations: [{ latitudeE7: 1 }] }, 'legacy'],
    ['another JSON object', { hello: 1 }, 'empty'],
    ['another JSON list', [{ hello: 1 }], 'not-timeline'],
    ['text', 'hello', 'not-timeline'],
    ['broken JSON', '{"semanticSegments":[}', 'not-timeline'],
    ['an empty file', '', 'not-timeline'],
    ['no segments', { semanticSegments: [] }, 'empty'],
  ])('rejects %s', async (_name, value, code) => {
    expect(await codeOf(value)).toBe(code);
  });

  it('accepts a byte order mark', async () => {
    expect(await codeOf(`\uFEFF${JSON.stringify({ semanticSegments: [androidVisit] })}`)).toBe(
      'imported',
    );
  });
});

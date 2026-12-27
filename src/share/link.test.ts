import { describe, expect, it } from 'vitest';
import { haversineKm } from '@/domain/geo';
import type { TransportMode } from '@/domain/types';
import { STYLE_LOOKS } from './card';
import { type SharedCard, createCardLink, openCardLink } from './link';
import { readCardData } from './link-hash';
import type { RouteLine } from './route';
import { dropRepeats, simplify } from './thin-lines';

const PAGE = 'https://example.com/app/';
const T0 = Date.parse('2024-04-03T00:00:00Z');

const makeLine = (points: [number, number][], fields: Partial<RouteLine> = {}): RouteLine => ({
  isEstimated: false,
  mode: 'car',
  points,
  times: points.map((_, i) => T0 + i * 60_000),
  ...fields,
});

const makeCard = (lines: RouteLine[], fields: Partial<SharedCard> = {}): SharedCard => ({
  isTrip: true,
  style: 'chronological',
  look: STYLE_LOOKS.chronological,
  ratio: '9:16',
  hasOutlines: true,
  facts: {
    days: { fromDay: 19_816, toDay: 19_816 },
    clock: { start: 455, end: 1439 },
    figures: [
      { name: 'distance', value: 123_456_789 },
      { name: 'time', value: 95 },
    ],
  },
  drawing: { lines, stops: [{ lat: 10, lng: 20 }], modes: ['car'] },
  ...fields,
});

const open = (link: string) => openCardLink(readCardData(new URL(link).hash)!);
const send = async (card: SharedCard) => open(await createCardLink(PAGE, card));

/** Repeats exactly, unlike `Math.random`. */
function createRandom(seed: number) {
  let state = seed;
  return () => (state = (state * 16_807) % 2_147_483_647) / 2_147_483_647;
}

function wander(random: () => number, count: number): [number, number][] {
  let [lng, lat] = [20, 10];
  let angle = random() * 6;
  return Array.from({ length: count }, () => {
    angle += random() - 0.5;
    lng += Math.cos(angle) / 1000;
    lat += Math.sin(angle) / 1000;
    return [lng, lat];
  });
}

describe('card links', () => {
  it('brings all choices, facts, and routes to the other side', async () => {
    const points: [number, number][] = [
      [20, 10],
      [20.05, 10.02],
      [20.1, 10.1],
    ];
    const card = makeCard([
      makeLine(points),
      makeLine(
        [
          [20.1, 10.1],
          [20.2, 10],
        ],
        { isEstimated: true, times: [T0 + 600_000, T0 + 900_000] },
      ),
    ]);
    const opened = await send(card);
    const { drawing, ...rest } = opened;
    const { drawing: original, ...expected } = card;
    expect(rest).toEqual(expected);
    expect(drawing.lines.map(({ isEstimated }) => isEstimated)).toEqual([false, true]);
    drawing.lines[0].points.forEach(([lng, lat], i) => {
      const km = haversineKm({ lng, lat }, { lng: points[i][0], lat: points[i][1] });
      expect(km).toBeLessThan(0.05);
    });
    expect(haversineKm(drawing.stops[0], original.stops[0])).toBeLessThan(0.05);
    expect(drawing.lines[1].times[1]).toBe(drawing.span![1]);
  });

  it('keeps a range of several days', async () => {
    for (const length of [1, 40, 41, 3000]) {
      const days = { fromDay: 19_816, toDay: 19_816 + length };
      const facts = { days, clock: null, figures: [] };
      const line = makeLine(wander(createRandom(5), 10));
      expect((await send(makeCard([line], { facts }))).facts).toEqual(facts);
    }
  });

  it('keeps transport modes only when the card shows them', async () => {
    const modes: TransportMode[] = ['ferry', 'car'];
    const lines = modes.map((mode, i) =>
      makeLine(
        [
          [20, 10 + i],
          [21, 10 + i],
        ],
        { mode },
      ),
    );
    const drawing = { lines, stops: [], modes };
    const look = { ...STYLE_LOOKS.minimal, coloring: 'mode' } as const;
    const shown = await send(makeCard(lines, { look, drawing }));
    expect(shown.drawing.lines.map(({ mode }) => mode)).toEqual(modes);
    expect(shown.drawing.modes).toEqual(modes);
    const plain = await send(makeCard(lines, { look: STYLE_LOOKS.minimal, drawing }));
    expect(new Set(plain.drawing.lines.map(({ mode }) => mode)).size).toBe(1);
    expect(plain.drawing.modes).toEqual([]);
  });

  it('leaves out times and stops that the card does not show', async () => {
    const card = makeCard([makeLine(wander(createRandom(1), 50))], { look: STYLE_LOOKS.minimal });
    const { drawing } = await send(card);
    expect(drawing.stops).toEqual([]);
    expect(drawing.lines.every(({ times }) => times.every((time) => time === 0))).toBe(true);
  });

  it('stays short enough for chat apps with years of data', async () => {
    const random = createRandom(7);
    const lines = Array.from({ length: 400 }, (_, i) =>
      makeLine(wander(random, 200), {
        times: Array.from({ length: 200 }, (_, k) => T0 + i * 1e6 + k),
      }),
    );
    const link = await createCardLink(PAGE, makeCard(lines));
    expect(link.length).toBeLessThanOrEqual(1900);
    expect(link).toMatch(/^https:\/\/example\.com\/app\/#card=[\w-]+$/);
    expect((await open(link)).drawing.lines.length).toBeGreaterThan(5);
  });

  it('works across the antimeridian', async () => {
    const { drawing } = await send(
      makeCard([
        makeLine([
          [179, 0],
          [-179, 1],
        ]),
      ]),
    );
    expect(drawing.lines[0].points[0][0]).toBeCloseTo(179, 1);
    expect(drawing.lines[0].points[1][0]).toBeCloseTo(-179, 1);
  });

  it('rejects links that are cut off or changed', async () => {
    const link = await createCardLink(PAGE, makeCard([makeLine(wander(createRandom(3), 80))]));
    const data = readCardData(new URL(link).hash)!;
    await expect(openCardLink(data.slice(0, -20))).rejects.toThrow();
    await expect(openCardLink('')).rejects.toThrow();
    await expect(openCardLink(`9${data.slice(1)}`)).rejects.toThrow();
    await expect(openCardLink('1%%%')).rejects.toThrow();
  });

  it('rejects a small link that unpacks to a huge one', async () => {
    const stream = new Blob([new Uint8Array(5_000_000)])
      .stream()
      .pipeThrough(new CompressionStream('deflate-raw'));
    const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
    const data = `1${Buffer.from(bytes).toString('base64url')}`;
    await expect(openCardLink(data)).rejects.toThrow('too much');
  });
});

describe('thinner lines', () => {
  const line = (points: [number, number][], group = 'a') => ({
    points,
    times: points.map((_, i) => i),
    group,
  });

  it('draws the same road once, but keeps the way that leaves it', () => {
    const road: [number, number][] = [
      [0, 0],
      [50, 0],
      [100, 0],
    ];
    const kept = dropRepeats([
      line(road),
      line([
        [0, 1],
        [50, 1],
        [50, 60],
      ]),
      line(road, 'b'),
    ]);
    expect(kept.map(({ points }) => points)).toEqual([
      road,
      [
        [50, 1],
        [50, 60],
      ],
      road,
    ]);
  });

  it('removes points on a straight line and keeps corners with their times', () => {
    const { points, times } = simplify(
      line([
        [0, 0],
        [10, 0],
        [20, 0],
        [20, 30],
      ]),
    );
    expect(points).toEqual([
      [0, 0],
      [20, 0],
      [20, 30],
    ]);
    expect(times).toEqual([0, 2, 3]);
  });
});

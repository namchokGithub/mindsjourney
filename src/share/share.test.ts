import { describe, expect, it } from 'vitest';
import { copy } from '@/copy';
import { haversineKm } from '@/domain/geo';
import { localDay } from '@/domain/time';
import { type LatLng, TRANSPORT_MODES } from '@/domain/types';
import { HOUR, T0, makeActivity, makeBlock, makeVisit } from '@/test-support';
import { buildTrack } from '@/timeline/build-legs';
import { buildView, findPrivatePlaces } from '@/view/build-view';
import {
  COLORINGS,
  type Card,
  type CardOptions,
  RATIO_NAMES,
  STYLE_LOOKS,
  STYLE_NAMES,
  type StyleName,
  buildCard,
} from './card';
import { findHiddenCircles } from '@/domain/hidden-ground';
import { hidePlaces } from './hide-places';
import { createOutlines } from './outlines';
import { type RouteLine, computeFigures, findBusiestPlace, selectSubject } from './route';
import { toSvg } from './svg';

const day = localDay(T0, 0);
const range = { fromDay: day, toDay: day };
const HOME: LatLng = { lat: 10, lng: 20 };
const MALL: LatLng = { lat: 10.1, lng: 20.1 };
const FAR: LatLng = { lat: 14, lng: 24 };
const HIDDEN_KM = 0.5;
const whole = { trip: null, around: null };

const visits = [
  // Began the day before, so the range has no visit at home before the first trip.
  makeVisit({ placeKey: 'home', kind: 'home', at: HOME, start: T0 - 2 * HOUR }),
  makeVisit({ placeKey: 'mall', at: MALL, start: T0 + 2 * HOUR, countryCode: 'AA' }),
  makeVisit({ placeKey: 'shop', at: MALL, start: T0 + 3 * HOUR, countryCode: 'AA' }),
  makeVisit({ placeKey: 'far', at: FAR, start: T0 + 8 * HOUR, countryCode: 'BB' }),
];

const view = buildView(
  {
    visits,
    activities: [
      makeActivity({ start: T0 + HOUR, from: HOME, to: MALL, distanceMeters: 15_000 }),
      makeActivity({ start: T0 + 5 * HOUR, from: MALL, to: FAR, distanceMeters: 600_000 }),
    ],
    pathBlocks: [],
  },
  buildTrack([
    makeBlock([
      [70, 10.0005, 20.0005],
      [90, 10.05, 20.03],
    ]),
  ]),
  range,
  [],
);
const subject = selectSubject(view, whole);

const kmTo = (place: LatLng, [lng, lat]: [number, number]) => haversineKm(place, { lat, lng });
/** How close the endless line through both points comes to the place, in km. */
function missKm(place: LatLng, a: [number, number], b: [number, number]) {
  const flat = ([lng, lat]: [number, number]) => [
    (lng - place.lng) * Math.cos((place.lat * Math.PI) / 180) * 111.19,
    (lat - place.lat) * 111.19,
  ];
  const [[ax, ay], [bx, by]] = [flat(a), flat(b)];
  return Math.abs(ax * by - ay * bx) / Math.hypot(bx - ax, by - ay);
}

describe('selectSubject', () => {
  it('joins the segments of a leg into one line', () => {
    expect(subject.lines).toHaveLength(2);
    expect(subject.lines[0]).toMatchObject({ isEstimated: false, mode: 'car' });
    expect(subject.lines[0].points).toHaveLength(4);
    expect(kmTo(HOME, subject.lines[0].points[0])).toBeLessThan(0.01);
  });

  it('keeps only what stays in the busiest area', () => {
    const busiest = findBusiestPlace(view.places)!;
    expect(busiest.at).toEqual(MALL);
    const { items, lines } = selectSubject(view, { trip: null, around: busiest.at });
    expect(lines).toHaveLength(1);
    expect(computeFigures(view, items)).toMatchObject({ meters: 15_000, places: 2, countries: 1 });
  });

  it('shows one trip with its two ends', () => {
    const last = view.items.findLastIndex((item) => item.kind === 'leg');
    const { lines, stops, items } = selectSubject(view, {
      trip: { first: last, last },
      around: null,
    });
    expect(lines).toHaveLength(1);
    expect(stops).toEqual([MALL, FAR]);
    expect(items).toHaveLength(1);
  });
});

describe('computeFigures', () => {
  it('agrees with the statistics of the summary', () => {
    const { statistics } = view;
    expect(computeFigures(view, view.items)).toEqual({
      meters: statistics.meters,
      milliseconds: 2 * HOUR,
      days: statistics.daysWithData,
      trips: 2,
      places: statistics.places,
      countries: statistics.countryCodes.length,
    });
  });
});

describe('hidePlaces', () => {
  const home = { placeKey: 'home', at: HOME };
  const straight = (isEstimated: boolean, points: [number, number][]): RouteLine => ({
    isEstimated,
    mode: 'car',
    points,
    times: points.map((_, i) => T0 + i * HOUR),
  });
  const hide = (lines: RouteLine[], salt = 'a') =>
    hidePlaces(
      { items: [], lines, stops: [HOME, MALL], modes: [] },
      findHiddenCircles([home], salt, HIDDEN_KM),
    );

  it('knows a home that has no visit in the date range', () => {
    expect(view.places.some(({ placeKey }) => placeKey === 'home')).toBe(false);
    expect(findPrivatePlaces(visits)).toEqual([home]);
  });

  it('leaves no point near the place, for any salt', () => {
    for (let i = 0; i < 50; i++) {
      const { lines, stops } = hidePlaces(
        subject,
        findHiddenCircles([home], `salt ${i}`, HIDDEN_KM),
      );
      const distances = lines.flatMap(({ points }) => points.map((point) => kmTo(HOME, point)));
      expect(Math.min(...distances)).toBeGreaterThan(HIDDEN_KM - 0.26);
      expect(stops).not.toContain(HOME);
    }
  });

  it('cuts a line that only passes by into two', () => {
    const { lines } = hide([
      straight(false, [
        [19.95, 10],
        [20.05, 10],
      ]),
    ]);
    expect(lines).toHaveLength(2);
    expect(lines[0].times[1]).toBeLessThan(lines[1].times[0]);
    expect(kmTo(HOME, lines[0].points[1])).toBeGreaterThan(HIDDEN_KM - 0.26);
  });

  it('does not let the rest of a straight line point at the place', () => {
    const targets: [number, number][] = [
      [20.1, 10.1],
      [19.9, 10.1],
      [20, 9.8],
    ];
    for (const isEstimated of [true, false]) {
      const { lines } = hide(targets.map((target) => straight(isEstimated, [[20, 10], target])));
      expect(lines).toHaveLength(3);
      const misses = lines.map(({ points }) => missKm(HOME, points[0], points[1]));
      expect(Math.max(...misses)).toBeGreaterThan(0.05);
    }
  });

  it('turns a long estimated line as a whole', () => {
    const points = Array.from({ length: 5 }, (_, i): [number, number] => [20 + i / 5, 10 + i / 5]);
    const [{ points: turned }] = hide([straight(true, points)]).lines;
    expect(turned[turned.length - 1][0]).toBeCloseTo(20.8, 6);
    const first = missKm(HOME, turned[0], turned[1]);
    expect(missKm(HOME, turned[2], turned[3])).toBeCloseTo(first, 1);
  });

  it('hides the same circle on every card, and another one on another device', () => {
    const line = straight(false, [
      [20, 10],
      [20.1, 10.1],
    ]);
    expect(hide([line])).toEqual(hide([line]));
    expect(hide([line], 'b')).not.toEqual(hide([line]));
  });

  it('keeps lines elsewhere as they are', () => {
    const line = straight(true, [
      [24, 14],
      [24.1, 14],
    ]);
    expect(hide([line]).lines[0]).toBe(line);
  });
});

describe('buildCard', () => {
  const options: CardOptions = {
    ...STYLE_LOOKS.minimal,
    style: 'minimal',
    ratio: '4:5',
    outlines: null,
    watermark: 'App',
  };
  const texts = {
    title: 'Title',
    start: 'A',
    end: 'B',
    modes: copy.modes,
    figures: [{ value: '1', label: 'One' }],
  };
  const measure = (text: string, size: number) => text.length * size * 0.6;
  const numbersOf = (d: string) => (d.match(/-?[\d.]+/g) ?? []).map(Number);
  const lineTo = (from: LatLng, to: LatLng): RouteLine => ({
    isEstimated: false,
    mode: 'ferry',
    points: [
      [from.lng, from.lat],
      [to.lng, to.lat],
    ],
    times: [T0, T0 + HOUR],
  });
  const routesOf = ({ shapes }: Card) => shapes.filter((shape) => shape.kind === 'path');
  const draw = (lines: RouteLine[], changes: Partial<CardOptions> = {}) => {
    const card = buildCard(
      { lines, stops: [MALL, FAR], modes: subject.modes },
      true,
      { ...options, ...changes },
      texts,
      measure,
    );
    const paths = routesOf(card);
    return { card, paths, numbers: paths.flatMap(({ d }) => numbersOf(d)) };
  };

  const inStyle = (style: StyleName): Partial<CardOptions> => ({ ...STYLE_LOOKS[style], style });

  it('keeps every route inside the card, in all styles, sizes and colorings', () => {
    for (const style of STYLE_NAMES) {
      for (const ratio of RATIO_NAMES) {
        for (const coloring of COLORINGS) {
          const { card, paths } = draw(subject.lines, { ...inStyle(style), ratio, coloring });
          expect(paths.length).toBeGreaterThan(0);
          for (const { d } of paths) {
            const numbers = numbersOf(d);
            expect(numbers.every(Number.isFinite)).toBe(true);
            for (let i = 0; i < numbers.length; i += 2) {
              expect(numbers[i]).toBeGreaterThanOrEqual(79);
              expect(numbers[i]).toBeLessThanOrEqual(card.width - 79);
              expect(numbers[i + 1]).toBeGreaterThanOrEqual(79);
              expect(numbers[i + 1]).toBeLessThanOrEqual(card.height - 79);
            }
          }
        }
      }
    }
  });

  it('draws a route across the antimeridian in one piece', () => {
    const { paths } = draw([lineTo({ lat: 0, lng: 178 }, { lat: 2, lng: -178 })]);
    expect(paths[0].d.match(/M/g)).toHaveLength(1);
  });

  it('does not blow up a very short route', () => {
    const { numbers } = draw([lineTo(HOME, { lat: 10.0001, lng: 20 })]);
    expect(numbers.every(Number.isFinite)).toBe(true);
    expect(Math.abs(numbers[1] - numbers[3])).toBeLessThan(40);
  });

  it('names the transport modes that it colors, longest way first', () => {
    const lines = [lineTo(HOME, MALL), { ...lineTo(MALL, FAR), mode: 'flight' as const }];
    const items = [
      { ...view.items.find((item) => item.kind === 'leg')!, mode: 'ferry', distanceMeters: 5 },
      { ...view.items.find((item) => item.kind === 'leg')!, mode: 'flight', distanceMeters: 9 },
    ] as typeof view.items;
    const { modes } = selectSubject({ ...view, items }, whole);
    const look = { ...options, coloring: 'mode' } as const;
    const card = buildCard({ lines, stops: [], modes }, true, look, texts, measure);
    const words = card.shapes.flatMap((shape) => (shape.kind === 'text' ? [shape.text] : []));
    expect(words.filter((word) => word === 'Ferry' || word === 'Flight')).toEqual([
      'Flight',
      'Ferry',
    ]);
    const colors = routesOf(card).map(({ stroke }) => stroke);
    expect(new Set(colors).size).toBe(2);
  });

  it('names every color, also when one row is too short', () => {
    const modes = [...TRANSPORT_MODES];
    const lines = TRANSPORT_MODES.map((mode) => ({ ...lineTo(HOME, MALL), mode }));
    for (const style of STYLE_NAMES) {
      const look: CardOptions = { ...options, style, ratio: '16:9', coloring: 'mode' };
      const { shapes } = buildCard({ lines, stops: [], modes }, true, look, texts, measure);
      const words = shapes.flatMap((shape) => (shape.kind === 'text' ? [shape.text] : []));
      for (const mode of TRANSPORT_MODES) expect(words).toContain(copy.modes[mode]);
    }
  });

  it('draws only the borders that the picture can show', () => {
    const near = Float64Array.of(20, 10.05, 20.05, 10.05);
    const far = Float64Array.of(120, 40, 121, 40);
    const outlines = createOutlines([near, far, Float64Array.of(-180, -90, 180, -90)], []);
    const without = draw([lineTo(HOME, MALL)]).paths;
    const withLines = draw([lineTo(HOME, MALL)], { outlines }).paths;
    expect(withLines).toHaveLength(without.length + 1);
    expect(withLines[0].d.match(/M/g)).toHaveLength(1);
  });

  it('writes the same shapes as SVG, with safe text and each path only once', () => {
    const { card, paths } = draw(subject.lines, { ...inStyle('neon'), watermark: '<b>&"' });
    const svg = toSvg(card, {
      font: 'data:font/woff2;base64,AA',
      logo: 'data:image/png;base64,AA',
    });
    expect(svg).toContain('&#60;b&#62;&#38;&#34;');
    expect(svg).not.toContain('<b>');
    expect(svg.match(/<image /g)).toHaveLength(1);
    expect(svg.split(paths[0].d)).toHaveLength(2);
    expect(svg.match(/<text /g)).toHaveLength(
      card.shapes.filter(({ kind }) => kind === 'text').length,
    );
    for (const [, id] of svg.matchAll(/(?:href="|url\()#(d\d+)/g))
      expect(svg.match(new RegExp(`id="${id}"`, 'g'))).toHaveLength(1);
  });

  it('has no background when transparent, and no route without lines', () => {
    const { card, paths } = draw([], { background: 'transparent' });
    expect(paths).toHaveLength(0);
    expect(card.shapes.some(({ kind }) => kind === 'rect')).toBe(false);
  });

  it('keeps wide numbers apart and inside the card', () => {
    const figures = ['123,456 km', '1,234 h', '12,345', '1,234'].map((value) => ({
      value,
      label: 'Time on the way',
    }));
    const small: CardOptions = { ...options, ratio: '1:1' };
    const card = buildCard(subject, false, small, { ...texts, figures }, measure);
    const boxes = card.shapes.flatMap((shape) =>
      shape.kind === 'text' && figures.some(({ value }) => value === shape.text)
        ? [[shape.x, shape.x + measure(shape.text, shape.size)]]
        : [],
    );
    expect(boxes).toHaveLength(4);
    boxes.slice(1).forEach(([left], i) => expect(left).toBeGreaterThan(boxes[i][1] + 20));
    expect(boxes[3][1]).toBeLessThanOrEqual(card.width - 79);
  });

  it('tells estimated routes from recorded ones', () => {
    const lines = [lineTo(HOME, MALL), { ...lineTo(MALL, FAR), isEstimated: true }];
    for (const style of STYLE_NAMES) {
      const { paths } = draw(lines, inStyle(style));
      expect(paths.some(({ isDashed }) => isDashed)).toBe(true);
      expect(paths.some(({ isDashed }) => !isDashed)).toBe(true);
    }
  });
});

import { type GeoProjection, geoMercator, geoPath } from 'd3-geo';
import { EARTH_RADIUS_KM, toLatLng, toUnit } from '@/domain/geo';
import type { LatLng } from '@/domain/types';
import type { RouteLine, Subject } from './route';

export const RATIOS = {
  '1:1': [1080, 1080],
  '4:5': [1080, 1350],
  '9:16': [1080, 1920],
  '16:9': [1920, 1080],
} as const;
export type Ratio = keyof typeof RATIOS;
export const RATIO_NAMES = Object.keys(RATIOS) as Ratio[];

export const STYLE_NAMES = ['minimal', 'neon', 'stats', 'chronological'] as const;
export type StyleName = (typeof STYLE_NAMES)[number];

export const BACKGROUNDS = ['solid', 'gradient', 'transparent'] as const;
export type Background = (typeof BACKGROUNDS)[number];

/** `ground` is the solid color and the start of the gradient. `ink` is for text and plain lines. */
export const TONES = {
  paper: { ground: '#f3efe6', end: '#dfd3bd', ink: '#1d2433' },
  night: { ground: '#04070f', end: '#16264a', ink: '#e6edf9' },
  dusk: { ground: '#160a26', end: '#5a1f52', ink: '#fbeaf4' },
  forest: { ground: '#06140f', end: '#17493a', ink: '#e6f6ee' },
  ocean: { ground: '#05263b', end: '#0b6a80', ink: '#e8f8fb' },
} as const;
export type Tone = keyof typeof TONES;
export const TONE_NAMES = Object.keys(TONES) as Tone[];

/** Each style is only a set of these choices plus the way it draws, so the user can change them. */
export const STYLE_DEFAULTS: Record<StyleName, { background: Background; tone: Tone }> = {
  minimal: { background: 'solid', tone: 'paper' },
  neon: { background: 'gradient', tone: 'dusk' },
  stats: { background: 'gradient', tone: 'ocean' },
  chronological: { background: 'solid', tone: 'night' },
};

const NEON_COLORS = ['#ff4fd8', '#8f6bff', '#33e1ff'];
/** From the start of the range to its end. */
const TIME_COLORS = ['#ffb03a', '#ff5f6d', '#b06bff', '#3fa9ff'];
const TIME_STEPS = 24;

/** Width in line widths, and opacity. Faint lines under the sharp one glow without a filter. */
const GLOW = [
  [7, 0.07],
  [4.5, 0.1],
  [2.6, 0.2],
];

const MARGIN = 80;
/** Stories have the buttons of the app above and below the picture. */
const STORY_MARGIN = 230;
/** A walk around the block should not fill the card with GPS noise. */
const MIN_WIDTH_KM = 0.6;
const STOP_RADIUS = 21;

export type Paint =
  string | { colors: readonly string[]; from: [number, number]; to: [number, number] };

export type Shape =
  | {
      kind: 'rect';
      x: number;
      y: number;
      width: number;
      height: number;
      radius: number;
      fill: Paint;
    }
  | { kind: 'path'; d: string; stroke: Paint; width: number; opacity: number; isDashed: boolean }
  | { kind: 'circle'; x: number; y: number; radius: number; fill: string; outline?: string }
  | {
      kind: 'text';
      x: number;
      y: number;
      text: string;
      size: number;
      weight: number;
      fill: string;
      opacity: number;
      align: 'left' | 'center' | 'right';
    };

export type Card = { width: number; height: number; shapes: Shape[] };

export type CardOptions = {
  style: StyleName;
  background: Background;
  tone: Tone;
  ratio: Ratio;
  /** The app name, or null without the watermark. */
  watermark: string | null;
};

export type CardTexts = {
  title: string;
  /** Names of the first and the last color of the chronological route. */
  start: string;
  end: string;
  figures: { value: string; label: string }[];
};

export type Measure = (text: string, size: number, weight: number) => number;

type Box = { x: number; y: number; width: number; height: number };

function mix(colors: readonly string[], share: number): string {
  const at = share * (colors.length - 1);
  const index = Math.min(Math.floor(at), colors.length - 2);
  const channels = [1, 3, 5].map((offset) => {
    const [from, to] = [colors[index], colors[index + 1]].map((color) =>
      parseInt(color.slice(offset, offset + 2), 16),
    );
    return Math.round(from + (to - from) * (at - index))
      .toString(16)
      .padStart(2, '0');
  });
  return `#${channels.join('')}`;
}

/** Turns the map so that the route is in its middle. This also joins routes across 180 degrees. */
function fitProjection(lines: RouteLine[], box: Box): GeoProjection {
  const sum = [0, 0, 0];
  for (const { points } of lines)
    for (const [lng, lat] of points) toUnit(lat, lng).forEach((value, i) => (sum[i] += value));
  const middle = toLatLng([sum[0], sum[1], sum[2]]);
  // The points are close together, so the lines need no extra ones on the way.
  const projection = geoMercator().rotate([-middle.lng, 0]).precision(0);
  projection.fitExtent(
    [
      [box.x, box.y],
      [box.x + box.width, box.y + box.height],
    ],
    { type: 'MultiLineString', coordinates: lines.map(({ points }) => points) },
  );
  const maxScale =
    (box.width / MIN_WIDTH_KM) * EARTH_RADIUS_KM * Math.cos((middle.lat * Math.PI) / 180);
  if (projection.scale() > maxScale) {
    projection.scale(maxScale).translate([0, 0]);
    const [[left, top], [right, bottom]] = geoPath(projection).bounds({
      type: 'MultiLineString',
      coordinates: lines.map(({ points }) => points),
    });
    projection.translate([
      box.x + box.width / 2 - (left + right) / 2,
      box.y + box.height / 2 - (top + bottom) / 2,
    ]);
  }
  return projection;
}

function pathOf(projection: GeoProjection, coordinates: [number, number][][]): string {
  return geoPath(projection).digits(1)({ type: 'MultiLineString', coordinates }) ?? '';
}

/** Cuts the lines where the time passes from one color to the next. Later lines cover earlier ones. */
function drawByTime(projection: GeoProjection, lines: RouteLine[], width: number): Shape[] {
  const start = lines.reduce((min, { times }) => Math.min(min, times[0]), Infinity);
  const end = lines.reduce((max, { times }) => Math.max(max, times[times.length - 1]), -Infinity);
  const steps = Array.from({ length: TIME_STEPS }, () => ({
    recorded: [] as [number, number][][],
    estimated: [] as [number, number][][],
  }));
  for (const { points, times, isEstimated } of lines) {
    let part: [number, number][] = [];
    let lastStep = -1;
    for (let i = 1; i < points.length; i++) {
      const share = (times[i] - start) / (end - start || 1);
      const step = Math.min(TIME_STEPS - 1, Math.floor(share * TIME_STEPS));
      if (step !== lastStep) {
        part = [points[i - 1]];
        steps[step][isEstimated ? 'estimated' : 'recorded'].push(part);
        lastStep = step;
      }
      part.push(points[i]);
    }
  }
  return steps.flatMap(({ recorded, estimated }, step) => {
    const stroke = mix(TIME_COLORS, step / (TIME_STEPS - 1));
    return [estimated, recorded].flatMap((parts, i): Shape[] =>
      parts.length === 0
        ? []
        : [
            {
              kind: 'path',
              d: pathOf(projection, parts),
              stroke,
              width,
              opacity: 1,
              isDashed: i === 0,
            },
          ],
    );
  });
}

/** Numbered in time order. A stop that would cover an earlier one is left out. */
function drawStops(projection: GeoProjection, stops: LatLng[], tone: Tone): Shape[] {
  const { ink, ground } = TONES[tone];
  const placed: [number, number][] = [];
  for (const { lat, lng } of stops) {
    const point = projection([lng, lat]);
    if (!point) continue;
    if (placed.some(([x, y]) => Math.hypot(point[0] - x, point[1] - y) < STOP_RADIUS * 2)) continue;
    placed.push(point);
  }
  return placed.flatMap(([x, y], i): Shape[] => [
    { kind: 'circle', x, y, radius: STOP_RADIUS, fill: ink, outline: ground },
    {
      kind: 'text',
      x,
      y: y + 8,
      text: String(i + 1),
      size: 23,
      weight: 700,
      fill: ground,
      opacity: 1,
      align: 'center',
    },
  ]);
}

function drawRoute(
  { lines, stops }: Subject,
  { style, tone }: CardOptions,
  isTrip: boolean,
  box: Box,
): Shape[] {
  if (lines.length === 0) return [];
  const projection = fitProjection(lines, box);
  const width = isTrip ? 9 : 5;
  if (style === 'chronological')
    return [...drawByTime(projection, lines, width), ...drawStops(projection, stops, tone)];
  return [true, false].flatMap((isDashed): Shape[] => {
    const parts = lines.filter(({ isEstimated }) => isEstimated === isDashed);
    if (parts.length === 0) return [];
    const d = pathOf(
      projection,
      parts.map(({ points }) => points),
    );
    if (style !== 'neon') {
      const opacity = isDashed ? 0.6 : 0.92;
      return [{ kind: 'path', d, stroke: TONES[tone].ink, width, opacity, isDashed }];
    }
    const stroke: Paint = {
      colors: NEON_COLORS,
      from: [box.x, box.y + box.height],
      to: [box.x + box.width, box.y],
    };
    return [
      ...GLOW.map(([times, opacity]): Shape => ({
        kind: 'path',
        d,
        stroke,
        width: width * times,
        opacity,
        isDashed: false,
      })),
      { kind: 'path', d, stroke, width, opacity: 1, isDashed },
    ];
  });
}

function drawWatermark(name: string, x: number, y: number, ink: string): Shape[] {
  return [
    { kind: 'circle', x: x + 20, y, radius: 18, fill: '#111c31', outline: '#3f7fd0' },
    {
      kind: 'path',
      d: `M${x + 9} ${y + 6}C${x + 13} ${y - 9} ${x + 25} ${y - 13} ${x + 32} ${y - 6}`,
      stroke: '#56c4ff',
      width: 3,
      opacity: 1,
      isDashed: false,
    },
    { kind: 'circle', x: x + 9, y: y + 6, radius: 3.5, fill: '#ffd9a0' },
    { kind: 'circle', x: x + 32, y: y - 6, radius: 3.5, fill: '#ffffff' },
    {
      kind: 'text',
      x: x + 52,
      y: y + 10,
      text: name,
      size: 29,
      weight: 600,
      fill: ink,
      opacity: 0.85,
      align: 'left',
    },
  ];
}

/** The largest size up to `size` at which every value fits into `width`. */
function fitSize(
  values: string[],
  size: number,
  weight: number,
  width: number,
  measure: Measure,
): number {
  const widest = Math.max(1, ...values.map((value) => measure(value, size, weight)));
  return Math.min(size, Math.floor((size * width) / widest));
}

type Figure = CardTexts['figures'][number];

const LABEL_SIZE = 26;
const MIN_GAP = 40;

function drawFigures(
  figures: Figure[],
  { x, y, width }: Pick<Box, 'x' | 'y' | 'width'>,
  size: number,
  ink: string,
  measure: Measure,
): Shape[] {
  const widthsAt = (size: number) =>
    figures.map(({ value, label }) =>
      Math.max(measure(value, size, 650), measure(label, LABEL_SIZE, 450)),
    );
  const spaceAt = (size: number) =>
    width - widthsAt(size).reduce((sum, each) => sum + each, 0) - MIN_GAP * (figures.length - 1);
  let valueSize = size;
  while (valueSize > LABEL_SIZE && spaceAt(valueSize) < 0) valueSize -= 2;
  const widths = widthsAt(valueSize);
  const gap = MIN_GAP + Math.min(50, Math.max(0, spaceAt(valueSize)) / (figures.length - 1 || 1));
  let left = x;
  return figures.flatMap(({ value, label }, i): Shape[] => {
    const at = { kind: 'text', x: left, fill: ink, align: 'left' } as const;
    left += widths[i] + gap;
    return [
      { ...at, y: y - 38, text: value, size: valueSize, weight: 650, opacity: 1 },
      { ...at, y, text: label, size: LABEL_SIZE, weight: 450, opacity: 0.7 },
    ];
  });
}

/** Everything on the card, from back to front, in pixels of the picture. */
export function buildCard(
  subject: Subject,
  isTrip: boolean,
  options: CardOptions,
  texts: CardTexts,
  measure: Measure,
): Card {
  const { style, background, tone, ratio, watermark } = options;
  const [width, height] = RATIOS[ratio];
  const { ground, end, ink } = TONES[tone];
  const { figures } = texts;
  const isLandscape = width > height;
  const top = ratio === '9:16' ? STORY_MARGIN : MARGIN;
  const bottom = height - top;
  const right = width - MARGIN;
  const inner = width - MARGIN * 2;
  const shapes: Shape[] = [];

  if (background !== 'transparent') {
    const fill: Paint =
      background === 'solid'
        ? ground
        : { colors: [ground, end], from: [0, 0], to: [width, height] };
    shapes.push({ kind: 'rect', x: 0, y: 0, width, height, radius: 0, fill });
  }

  const title = (x: number, y: number, space: number): Shape => ({
    kind: 'text',
    x,
    y,
    text: texts.title,
    size: fitSize([texts.title], 36, 500, space, measure),
    weight: 500,
    fill: ink,
    opacity: 0.85,
    align: 'left',
  });

  if (style === 'stats' && figures.length > 0) {
    // The first number is the headline. In landscape the text stands next to the route.
    const [first, ...rest] = figures;
    const textWidth = isLandscape ? inner * 0.44 : inner;
    const restHeight = rest.length > 0 ? 150 : 0;
    const headline = bottom - restHeight - 78;
    const size = fitSize([first.value], isLandscape ? 190 : 230, 700, textWidth, measure);
    const at = { kind: 'text', x: MARGIN, fill: ink, align: 'left' } as const;
    const routeTop = watermark ? top + 70 : top;
    const routeBox = isLandscape
      ? { x: MARGIN + inner * 0.5, y: top, width: inner * 0.5, height: bottom - top }
      : { x: MARGIN, y: routeTop, width: inner, height: headline - size - 90 - routeTop };
    shapes.push(
      ...drawRoute(subject, options, isTrip, routeBox),
      title(MARGIN, headline - size * 0.8 - 24, textWidth),
      { ...at, y: headline, text: first.value, size, weight: 700, opacity: 1 },
      { ...at, y: headline + 66, text: first.label, size: 32, weight: 450, opacity: 0.75 },
      ...drawFigures(rest, { x: MARGIN, y: bottom, width: textWidth }, 58, ink, measure),
    );
  } else {
    const figuresTop = figures.length > 0 ? bottom - 38 - 62 : bottom + 32;
    const hasScale = style === 'chronological' && subject.lines.length > 0;
    const titleY = figuresTop - 32;
    // The scale already names both dates.
    const textTop = hasScale ? titleY - 66 : titleY - 36;
    const routeTop = watermark ? top + 70 : top;
    shapes.push(
      ...drawRoute(subject, options, isTrip, {
        x: MARGIN,
        y: routeTop,
        width: inner,
        height: textTop - 56 - routeTop,
      }),
    );
    if (hasScale) {
      const label = {
        kind: 'text',
        y: titleY,
        size: 30,
        weight: 500,
        fill: ink,
        opacity: 0.85,
      } as const;
      shapes.push(
        {
          kind: 'rect',
          x: MARGIN,
          y: titleY - 60,
          width: inner,
          height: 10,
          radius: 5,
          fill: { colors: TIME_COLORS, from: [MARGIN, 0], to: [right, 0] },
        },
        { ...label, x: MARGIN, text: texts.start, align: 'left' },
        { ...label, x: right, text: texts.end, align: 'right' },
      );
    } else shapes.push(title(MARGIN, titleY, inner));
    shapes.push(...drawFigures(figures, { x: MARGIN, y: bottom, width: inner }, 62, ink, measure));
  }

  if (watermark) shapes.push(...drawWatermark(watermark, MARGIN, top + 20, ink));
  return { width, height, shapes };
}

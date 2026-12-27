import { type GeoProjection, geoMercator, geoPath } from 'd3-geo';
import { MODE_COLORS } from '@/globe/palette';
import { EARTH_RADIUS_KM, toLatLng, toUnit } from '@/domain/geo';
import type { LatLng, TransportMode } from '@/domain/types';
import type { Outlines } from './outlines';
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

export const COLORINGS = ['single', 'gradient', 'mode', 'time'] as const;
export type Coloring = (typeof COLORINGS)[number];

/** `ink` takes the text color of the tone. */
export const LINE_COLORS = {
  ink: null,
  coral: '#ff5f4a',
  amber: '#f5a623',
  green: '#2fc98a',
  sky: '#3fa9ff',
  pink: '#ff4fa3',
} as const;
export type LineColor = keyof typeof LINE_COLORS;
export const LINE_COLOR_NAMES = Object.keys(LINE_COLORS) as LineColor[];

/** From the bottom left to the top right of the route. */
export const GRADIENTS = {
  neon: ['#ff4fd8', '#8f6bff', '#33e1ff'],
  sunset: ['#ffcf4a', '#ff7a45', '#e8387f'],
  aurora: ['#35e08c', '#2cc3d8', '#5a7bff'],
} as const;
export type Gradient = keyof typeof GRADIENTS;
export const GRADIENT_NAMES = Object.keys(GRADIENTS) as Gradient[];

export const LINE_WIDTHS = { thin: 0.55, normal: 1, thick: 1.8 } as const;
export type LineWidth = keyof typeof LINE_WIDTHS;
export const LINE_WIDTH_NAMES = Object.keys(LINE_WIDTHS) as LineWidth[];

/** What a style decides. The user can change each choice afterwards. */
export type Look = {
  background: Background;
  tone: Tone;
  coloring: Coloring;
  lineColor: LineColor;
  gradient: Gradient;
  lineWidth: LineWidth;
  hasGlow: boolean;
  hasStops: boolean;
};

const PLAIN: Look = {
  background: 'solid',
  tone: 'paper',
  coloring: 'single',
  lineColor: 'ink',
  gradient: 'neon',
  lineWidth: 'normal',
  hasGlow: false,
  hasStops: false,
};
export const STYLE_LOOKS: Record<StyleName, Look> = {
  minimal: PLAIN,
  neon: { ...PLAIN, background: 'gradient', tone: 'dusk', coloring: 'gradient', hasGlow: true },
  stats: { ...PLAIN, background: 'gradient', tone: 'ocean' },
  chronological: { ...PLAIN, tone: 'night', coloring: 'time', hasStops: true },
};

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

export type CardOptions = Look & {
  style: StyleName;
  ratio: Ratio;
  /** Coasts and borders behind the route, or null without them. */
  outlines: Outlines | null;
  /** The app name, or null without the watermark. */
  watermark: string | null;
};

export type CardTexts = {
  title: string;
  /** Names of the first and the last color of the chronological route. */
  start: string;
  end: string;
  modes: Record<TransportMode, string>;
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

type Point = readonly [number, number];

/** SVG path data. Leaves out points that nobody could tell apart, so that the file stays small. */
function pathOf(projection: GeoProjection, lines: Iterable<Iterable<Point>>, minStep = 0.8) {
  const halfWorld = Math.PI * projection.scale();
  const parts: string[] = [];
  const write = (command: string, [x, y]: Point) =>
    parts.push(`${command}${Math.round(x * 10) / 10} ${Math.round(y * 10) / 10}`);
  for (const line of lines) {
    let written: Point | null = null;
    let last: Point | null = null;
    for (const at of line) {
      const point = projection(at as [number, number])!;
      // The line leaves the map at one side and comes back at the other one.
      if (last && Math.abs(point[0] - last[0]) > halfWorld) {
        if (last !== written) write('L', last);
        written = null;
      }
      last = point;
      if (!written) write('M', point);
      else if (Math.hypot(point[0] - written[0], point[1] - written[1]) >= minStep)
        write('L', point);
      else continue;
      written = point;
    }
    if (last && last !== written) write('L', last);
  }
  return parts.join('');
}

type Stroke = { lines: Point[][]; stroke: Paint; isDashed: boolean };

const byKind = (lines: RouteLine[], stroke: Paint): Stroke[] =>
  [true, false].map((isDashed) => ({
    lines: lines.filter(({ isEstimated }) => isEstimated === isDashed).map(({ points }) => points),
    stroke,
    isDashed,
  }));

/** Cuts the lines where the time passes from one color to the next. */
function strokesByTime(lines: RouteLine[]): Stroke[] {
  const start = lines.reduce((min, { times }) => Math.min(min, times[0]), Infinity);
  const end = lines.reduce((max, { times }) => Math.max(max, times[times.length - 1]), -Infinity);
  const strokes = Array.from({ length: TIME_STEPS }, (_, step) =>
    byKind([], mix(TIME_COLORS, step / (TIME_STEPS - 1))),
  );
  for (const { points, times, isEstimated } of lines) {
    let part: Point[] = [];
    let lastStep = -1;
    for (let i = 1; i < points.length; i++) {
      const share = (times[i] - start) / (end - start || 1);
      const step = Math.min(TIME_STEPS - 1, Math.floor(share * TIME_STEPS));
      if (step !== lastStep) {
        part = [points[i - 1]];
        strokes[step][isEstimated ? 0 : 1].lines.push(part);
        lastStep = step;
      }
      part.push(points[i]);
    }
  }
  return strokes.flat();
}

/** The colors of the globe are made for dark ground. */
const modeColor = (mode: TransportMode, tone: Tone) =>
  tone === 'paper' ? mix([MODE_COLORS[mode], TONES.paper.ink], 0.35) : MODE_COLORS[mode];

/** Longest way on the card first. */
function findModes(subject: Subject): TransportMode[] {
  const drawn = new Set(subject.lines.map(({ mode }) => mode));
  const meters = new Map<TransportMode, number>();
  for (const item of subject.items) {
    if (item.kind === 'leg' && drawn.has(item.mode))
      meters.set(item.mode, (meters.get(item.mode) ?? 0) + item.distanceMeters);
  }
  return [...meters].sort((a, b) => b[1] - a[1]).map(([mode]) => mode);
}

/** From back to front: later times, and shorter ways, cover the others. */
function findStrokes(subject: Subject, options: CardOptions, box: Box): Stroke[] {
  const { lines } = subject;
  const { coloring, lineColor, gradient, tone } = options;
  switch (coloring) {
    case 'single':
      return byKind(lines, LINE_COLORS[lineColor] ?? TONES[tone].ink);
    case 'gradient':
      return byKind(lines, {
        colors: GRADIENTS[gradient],
        from: [box.x, box.y + box.height],
        to: [box.x + box.width, box.y],
      });
    case 'mode':
      return findModes(subject).flatMap((mode) =>
        byKind(
          lines.filter((line) => line.mode === mode),
          modeColor(mode, tone),
        ),
      );
    case 'time':
      return strokesByTime(lines);
  }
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
  subject: Subject,
  options: CardOptions,
  isTrip: boolean,
  box: Box,
  [width, height]: readonly [number, number],
): Shape[] {
  if (subject.lines.length === 0) return [];
  const { outlines, tone, coloring, hasGlow, hasStops, lineWidth } = options;
  const projection = fitProjection(subject.lines, box);
  const lineSize = (isTrip ? 9 : 5) * LINE_WIDTHS[lineWidth];
  const strokes = findStrokes(subject, options, box)
    .filter(({ lines }) => lines.length > 0)
    .map(({ lines, stroke, isDashed }) => ({ d: pathOf(projection, lines), stroke, isDashed }));
  const shapes: Shape[] = [];
  if (outlines) {
    const d = pathOf(projection, outlines(projection, width, height), 1.5);
    const stroke = TONES[tone].ink;
    if (d) shapes.push({ kind: 'path', d, stroke, width: 2, opacity: 0.2, isDashed: false });
  }
  if (hasGlow)
    for (const [times, opacity] of GLOW)
      for (const { d, stroke } of strokes)
        shapes.push({ kind: 'path', d, stroke, width: lineSize * times, opacity, isDashed: false });
  for (const { d, stroke, isDashed } of strokes) {
    const opacity = isDashed && coloring === 'single' ? 0.6 : 1;
    shapes.push({ kind: 'path', d, stroke, width: lineSize, opacity, isDashed });
  }
  if (hasStops) shapes.push(...drawStops(projection, subject.stops, tone));
  return shapes;
}

const LEGEND_SIZE = 27;

const LEGEND_ROW = 42;

/** Rows with a dot and a name for each color. `y` is the line of the last row. */
function drawModes(
  modes: TransportMode[],
  { names, tone }: { names: Record<TransportMode, string>; tone: Tone },
  { x, y, width }: Pick<Box, 'x' | 'y' | 'width'>,
  measure: Measure,
): { shapes: Shape[]; rows: number } {
  let left = x;
  let rows = 1;
  const placed = modes.map((mode) => {
    const size = 30 + measure(names[mode], LEGEND_SIZE, 500);
    if (left > x && left + size > x + width) {
      left = x;
      rows++;
    }
    const at = { mode, left, row: rows };
    left += size + 34;
    return at;
  });
  const shapes = placed.flatMap(({ mode, left, row }): Shape[] => {
    const bottom = y - (rows - row) * LEGEND_ROW;
    return [
      { kind: 'circle', x: left + 9, y: bottom - 9, radius: 9, fill: modeColor(mode, tone) },
      {
        kind: 'text',
        x: left + 30,
        y: bottom,
        text: names[mode],
        size: LEGEND_SIZE,
        weight: 500,
        fill: TONES[tone].ink,
        opacity: 0.85,
        align: 'left',
      },
    ];
  });
  return { shapes, rows };
}

const drawTimeBar = (x: number, y: number, width: number): Shape => ({
  kind: 'rect',
  x,
  y,
  width,
  height: 10,
  radius: 5,
  fill: { colors: TIME_COLORS, from: [x, 0], to: [x + width, 0] },
});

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
  const { style, background, tone, ratio, watermark, coloring } = options;
  const canvas = RATIOS[ratio];
  const [width, height] = canvas;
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

  const isEmpty = subject.lines.length === 0;
  const hasTimeBar = coloring === 'time' && !isEmpty;
  const hasModes = coloring === 'mode' && !isEmpty;
  /** The names of the transport colors above a title at `titleY`, and the height that they take. */
  const drawLegend = (titleY: number, space: number) => {
    if (!hasModes) return { shapes: [], height: 0 };
    const box = { x: MARGIN, y: titleY - 56, width: space };
    const { shapes, rows } = drawModes(
      findModes(subject),
      { names: texts.modes, tone },
      box,
      measure,
    );
    return { shapes, height: 20 + rows * LEGEND_ROW };
  };

  if (style === 'stats' && figures.length > 0) {
    // The first number is the headline. In landscape the text stands next to the route.
    const [first, ...rest] = figures;
    const textWidth = isLandscape ? inner * 0.44 : inner;
    const restHeight = rest.length > 0 ? 150 : 0;
    const headline = bottom - restHeight - 78;
    const size = fitSize([first.value], isLandscape ? 190 : 230, 700, textWidth, measure);
    const at = { kind: 'text', x: MARGIN, fill: ink, align: 'left' } as const;
    const titleY = headline - size * 0.8 - 24;
    const legend = drawLegend(titleY, textWidth);
    const routeTop = watermark ? top + 70 : top;
    const routeBox = isLandscape
      ? { x: MARGIN + inner * 0.5, y: top, width: inner * 0.5, height: bottom - top }
      : {
          x: MARGIN,
          y: routeTop,
          width: inner,
          height: headline - size - 90 - (hasTimeBar ? 40 : legend.height) - routeTop,
        };
    shapes.push(
      ...drawRoute(subject, options, isTrip, routeBox, canvas),
      ...(hasTimeBar ? [drawTimeBar(MARGIN, titleY - 62, textWidth)] : []),
      ...legend.shapes,
      title(MARGIN, titleY, textWidth),
      { ...at, y: headline, text: first.value, size, weight: 700, opacity: 1 },
      { ...at, y: headline + 66, text: first.label, size: 32, weight: 450, opacity: 0.75 },
      ...drawFigures(rest, { x: MARGIN, y: bottom, width: textWidth }, 58, ink, measure),
    );
  } else {
    const figuresTop = figures.length > 0 ? bottom - 38 - 62 : bottom + 32;
    const titleY = figuresTop - 32;
    const legend = drawLegend(titleY, inner);
    const textTop = hasTimeBar ? titleY - 66 : titleY - 36 - legend.height;
    const routeTop = watermark ? top + 70 : top;
    shapes.push(
      ...drawRoute(
        subject,
        options,
        isTrip,
        { x: MARGIN, y: routeTop, width: inner, height: textTop - 56 - routeTop },
        canvas,
      ),
      ...legend.shapes,
    );
    if (hasTimeBar) {
      // The ends of the bar already name both dates.
      const label = {
        kind: 'text',
        y: titleY,
        size: 30,
        weight: 500,
        fill: ink,
        opacity: 0.85,
      } as const;
      shapes.push(
        drawTimeBar(MARGIN, titleY - 60, inner),
        { ...label, x: MARGIN, text: texts.start, align: 'left' },
        { ...label, x: right, text: texts.end, align: 'right' },
      );
    } else shapes.push(title(MARGIN, titleY, inner));
    shapes.push(...drawFigures(figures, { x: MARGIN, y: bottom, width: inner }, 62, ink, measure));
  }

  if (watermark) shapes.push(...drawWatermark(watermark, MARGIN, top + 20, ink));
  return { width, height, shapes };
}

import { geoMercatorRaw } from 'd3-geo';
import { toLatLng, toUnit } from '@/domain/geo';
import { type LatLng, TRANSPORT_MODES } from '@/domain/types';
import {
  BACKGROUNDS,
  COLORINGS,
  type Drawing,
  GRADIENT_NAMES,
  LINE_COLOR_NAMES,
  LINE_WIDTH_NAMES,
  type Look,
  RATIO_NAMES,
  type Ratio,
  STYLE_NAMES,
  type StyleName,
  TONE_NAMES,
} from './card';
import { type CardFacts, FIGURE_NAMES } from './facts';
import { CARD_HASH } from './link-hash';
import type { RouteLine } from './route';
import { type GridLine, dropRepeats, simplify } from './thin-lines';

/** Everything that a link holds. The other side draws the card from it, without a server. */
export type SharedCard = {
  isTrip: boolean;
  style: StyleName;
  look: Look;
  ratio: Ratio;
  hasOutlines: boolean;
  facts: CardFacts;
  drawing: Drawing;
};

/** The first character of the data. Change it when old links can no longer be read. */
const VERSION = '1';
/** Discord cuts messages at 2,000 characters. Most other apps allow more. */
const MAX_LENGTH = 1900;
/** Links come from strangers, so stop before a small link fills the memory. */
const MAX_BYTES = 100_000;

/** About one pixel of the card. Coarser grids follow until the link is short enough. */
const FINEST_GRID = 1000;
const COARSEST_GRID = 20;
const GRID_STEP = 0.75;
/** Finer than the 24 colors of the time scale. */
const TIME_STEPS = 240;

const RAD = Math.PI / 180;
const ANGLE_SCALE = 1e4;
const ORIGIN_SCALE = 1e9;
const UNIT_SCALE = 1e12;

class Writer {
  readonly bytes: number[] = [];
  /** Works without bit operations, because some values need more than 32 bits. */
  count(value: number) {
    let rest = Math.round(value);
    while (rest > 127) {
      this.bytes.push((rest % 128) + 128);
      rest = Math.floor(rest / 128);
    }
    this.bytes.push(rest);
  }
  signed(value: number) {
    const whole = Math.round(value);
    this.count(whole < 0 ? -whole * 2 - 1 : whole * 2);
  }
  choice<Name>(names: readonly Name[], name: Name) {
    this.count(names.indexOf(name));
  }
}

class Reader {
  private at = 0;
  constructor(private readonly bytes: Uint8Array) {}
  count(): number {
    let value = 0;
    for (let scale = 1; scale < 2 ** 50; scale *= 128) {
      if (this.at >= this.bytes.length) break;
      const byte = this.bytes[this.at++];
      value += (byte % 128) * scale;
      if (byte < 128) return value;
    }
    throw new Error('The link is cut off');
  }
  signed(): number {
    const value = this.count();
    return value % 2 === 1 ? -(value + 1) / 2 : value / 2;
  }
  choice<Name>(names: readonly Name[]): Name {
    const index = this.count();
    if (index >= names.length) throw new Error('The link has an unknown choice');
    return names[index];
  }
  /** Each item takes at least one byte, so a wrong length fails here and not in a huge loop. */
  list<Item>(read: () => Item): Item[] {
    const length = this.count();
    if (length > this.bytes.length - this.at) throw new Error('The link is cut off');
    return Array.from({ length }, read);
  }
  dayCount(): number {
    const days = this.count();
    if (days > 100_000) throw new Error('The link has a wrong date');
    return days;
  }
  day(): number {
    const day = this.signed();
    if (Math.abs(day) > 100_000) throw new Error('The link has a wrong date');
    return day;
  }
}

const turn = (degrees: number) => ((((degrees + 180) % 360) + 360) % 360) - 180;

/** A flat map around the route. Its unit is one step of the grid. */
type Grid = { middle: number; left: number; bottom: number; unit: number };

function toFlat(middle: number, lng: number, lat: number) {
  return geoMercatorRaw(turn(lng - middle) * RAD, Math.max(-85, Math.min(85, lat)) * RAD);
}

function fromGrid({ middle, left, bottom, unit }: Grid, x: number, y: number): [number, number] {
  const [lambda, phi] = geoMercatorRaw.invert!(left + x * unit, bottom + y * unit);
  return [turn(lambda / RAD + middle), phi / RAD];
}

function middleOf(lines: RouteLine[]): number {
  const sum = [0, 0, 0];
  for (const { points } of lines)
    for (const [lng, lat] of points) toUnit(lat, lng).forEach((value, i) => (sum[i] += value));
  return Math.round(toLatLng([sum[0], sum[1], sum[2]]).lng * ANGLE_SCALE) / ANGLE_SCALE;
}

type FlatLine = Pick<RouteLine, 'isEstimated' | 'mode'> & {
  points: [number, number][];
  times: number[];
};

type Flat = { middle: number; box: number[]; lines: FlatLine[] };

function flatten({ lines }: Drawing): Flat {
  const middle = middleOf(lines);
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  let [start, end] = [Infinity, -Infinity];
  for (const { times } of lines) {
    start = Math.min(start, times[0]);
    end = Math.max(end, times[times.length - 1]);
  }
  const flat = lines.map((line): FlatLine => ({
    isEstimated: line.isEstimated,
    mode: line.mode,
    points: line.points.map(([lng, lat]) => {
      const [x, y] = toFlat(middle, lng, lat);
      box[0] = Math.min(box[0], x);
      box[1] = Math.min(box[1], y);
      box[2] = Math.max(box[2], x);
      box[3] = Math.max(box[3], y);
      return [x, y];
    }),
    times: line.times.map((time) => Math.round(((time - start) / (end - start || 1)) * TIME_STEPS)),
  }));
  return { middle, box, lines: flat };
}

function pack(shared: SharedCard, { middle, box, lines }: Flat, steps: number): Uint8Array {
  const { style, look, facts, drawing } = shared;
  const { coloring } = look;
  const writer = new Writer();
  writer.choice(STYLE_NAMES, style);
  writer.choice(RATIO_NAMES, shared.ratio);
  writer.choice(BACKGROUNDS, look.background);
  writer.choice(TONE_NAMES, look.tone);
  writer.choice(COLORINGS, coloring);
  writer.choice(LINE_COLOR_NAMES, look.lineColor);
  writer.choice(GRADIENT_NAMES, look.gradient);
  writer.choice(LINE_WIDTH_NAMES, look.lineWidth);
  const flags = [shared.isTrip, shared.hasOutlines, look.hasGlow, look.hasStops, !!facts.clock];
  writer.count(flags.reduce((sum, flag, i) => sum + (flag ? 2 ** i : 0), 0));

  writer.signed(facts.days.fromDay);
  writer.count(facts.days.toDay - facts.days.fromDay);
  if (facts.clock) {
    writer.count(facts.clock.start);
    writer.count(facts.clock.end);
  }
  writer.count(facts.figures.length);
  for (const { name, value } of facts.figures) {
    writer.choice(FIGURE_NAMES, name);
    writer.count(value);
  }

  const [left, bottom, right, top] = box;
  // At least about one meter, for a route that has only one point.
  const unit = Math.max((Math.max(right - left, top - bottom) || 0) / steps, 2e-7);
  const grid: Grid = {
    middle,
    left: Math.round(left * ORIGIN_SCALE) / ORIGIN_SCALE,
    bottom: Math.round(bottom * ORIGIN_SCALE) / ORIGIN_SCALE,
    unit: Math.round(unit * UNIT_SCALE) / UNIT_SCALE,
  };
  writer.signed(middle * ANGLE_SCALE);
  writer.signed(grid.left * ORIGIN_SCALE);
  writer.signed(grid.bottom * ORIGIN_SCALE);
  writer.count(grid.unit * UNIT_SCALE);
  const toGrid = ([x, y]: readonly [number, number]): [number, number] => [
    Math.round((x - grid.left) / grid.unit),
    Math.round((y - grid.bottom) / grid.unit),
  ];

  const usesModes = coloring === 'mode';
  const usesTime = coloring === 'time';
  const onGrid = lines.map((line): GridLine & FlatLine => ({
    ...line,
    points: line.points.map(toGrid),
    group: `${line.isEstimated} ${usesModes ? line.mode : ''}`,
  }));
  // On the card later lines cover earlier ones, so with time colors the later one of two stays.
  const kept = (usesTime ? dropRepeats(onGrid.reverse()).reverse() : dropRepeats(onGrid)).map(
    (line) => simplify(line),
  );

  writer.count(usesModes ? drawing.modes.length : 0);
  if (usesModes) for (const mode of drawing.modes) writer.choice(TRANSPORT_MODES, mode);
  let last = [0, 0];
  const writePoint = ([x, y]: readonly [number, number]) => {
    writer.signed(x - last[0]);
    writer.signed(y - last[1]);
    last = [x, y];
  };
  const stops = look.hasStops ? drawing.stops : [];
  writer.count(stops.length);
  for (const { lat, lng } of stops) writePoint(toGrid(toFlat(middle, lng, lat)));
  writer.count(kept.length);
  for (const { points, times, mode, isEstimated } of kept) {
    const modeIndex = usesModes ? TRANSPORT_MODES.indexOf(mode) : 0;
    writer.count(modeIndex * 2 + (isEstimated ? 1 : 0));
    writer.count(points.length);
    points.forEach((point, i) => {
      writePoint(point);
      if (usesTime) writer.count(i === 0 ? times[0] : Math.max(0, times[i] - times[i - 1]));
    });
  }
  return Uint8Array.from(writer.bytes);
}

function unpack(bytes: Uint8Array): SharedCard {
  const reader = new Reader(bytes);
  const style = reader.choice(STYLE_NAMES);
  const ratio = reader.choice(RATIO_NAMES);
  const choices = {
    background: reader.choice(BACKGROUNDS),
    tone: reader.choice(TONE_NAMES),
    coloring: reader.choice(COLORINGS),
    lineColor: reader.choice(LINE_COLOR_NAMES),
    gradient: reader.choice(GRADIENT_NAMES),
    lineWidth: reader.choice(LINE_WIDTH_NAMES),
  };
  const flags = reader.count();
  const [isTrip, hasOutlines, hasGlow, hasStops, hasClock] = [1, 2, 4, 8, 16].map(
    (bit) => (flags & bit) !== 0,
  );
  const fromDay = reader.day();
  const days = { fromDay, toDay: fromDay + reader.dayCount() };
  const clock = hasClock ? { start: reader.count() % 1440, end: reader.count() % 1440 } : null;
  const figures = reader
    .list(() => ({ name: reader.choice(FIGURE_NAMES), value: reader.count() }))
    .slice(0, 4);

  const grid: Grid = {
    middle: reader.signed() / ANGLE_SCALE,
    left: reader.signed() / ORIGIN_SCALE,
    bottom: reader.signed() / ORIGIN_SCALE,
    unit: reader.count() / UNIT_SCALE,
  };
  const modes = reader.list(() => reader.choice(TRANSPORT_MODES));
  const last = [0, 0];
  const readPoint = () => {
    last[0] += reader.signed();
    last[1] += reader.signed();
    const point = fromGrid(grid, last[0], last[1]);
    if (!point.every(Number.isFinite) || Math.abs(point[1]) > 86)
      throw new Error('The link has a point outside the map');
    return point;
  };
  const stops = reader.list((): LatLng => {
    const [lng, lat] = readPoint();
    return { lat, lng };
  });
  const lines = reader.list((): RouteLine => {
    const kind = reader.count();
    const mode = TRANSPORT_MODES[Math.floor(kind / 2)];
    if (!mode) throw new Error('The link has an unknown choice');
    const times: number[] = [];
    const points = reader.list(() => {
      const point = readPoint();
      const step = choices.coloring === 'time' ? reader.count() : 0;
      times.push((times[times.length - 1] ?? 0) + step);
      return point;
    });
    if (points.length < 2) throw new Error('The link has a line without a length');
    return { isEstimated: kind % 2 === 1, mode, points, times };
  });
  return {
    isTrip,
    style,
    ratio,
    hasOutlines,
    look: { ...choices, hasGlow, hasStops },
    facts: { days, clock, figures },
    drawing: { lines, stops, modes, span: [0, TIME_STEPS] },
  };
}

async function pass(bytes: Uint8Array, stream: CompressionStream | DecompressionStream) {
  const reader = new Blob([Uint8Array.from(bytes)]).stream().pipeThrough(stream).getReader();
  const result: number[] = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return Uint8Array.from(result);
    if (result.length + value.length > MAX_BYTES) {
      await reader.cancel();
      throw new Error('The link holds too much data');
    }
    for (const byte of value) result.push(byte);
  }
}

const toText = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');

const toBytes = (text: string) =>
  Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (character) =>
    character.charCodeAt(0),
  );

/**
 * Makes a link to the card. `page` is the address of the app. Browsers do not send the part after
 * the `#` to the web host. The routes lose detail until the link is short enough for chat apps.
 */
export async function createCardLink(page: string, shared: SharedCard): Promise<string> {
  const flat = flatten(shared.drawing);
  for (let steps = FINEST_GRID; steps >= COARSEST_GRID; steps *= GRID_STEP) {
    const bytes = pack(shared, flat, steps);
    // Compression saves a third at most, so do not even try it with far too much data.
    if (bytes.length > MAX_LENGTH * 1.5) continue;
    const packed = await pass(bytes, new CompressionStream('deflate-raw'));
    const link = `${page}${CARD_HASH}${VERSION}${toText(packed)}`;
    if (link.length <= MAX_LENGTH) return link;
  }
  throw new Error('The card does not fit into a link');
}

/** Fails when the link is cut off or changed. */
export async function openCardLink(data: string): Promise<SharedCard> {
  if (data[0] !== VERSION) throw new Error('The link comes from another version');
  return unpack(await pass(toBytes(data.slice(1)), new DecompressionStream('deflate-raw')));
}

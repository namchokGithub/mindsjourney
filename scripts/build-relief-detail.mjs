// Builds the sharp relief of Thailand for the Geo style from the Copernicus elevation model.
// Run it with `pnpm relief`. It needs cwebp and dwebp, and downloads about 0.5 GB once.
//
// The elevation gives the shape of the mountains and the exact shores. The colors come from the
// relief picture of the whole world, so that Thailand fits into the ground around it.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateSync } from 'node:zlib';
import {
  TILE,
  boundsOf,
  cached,
  download,
  downloadIfExists,
  encodeAll,
  inParallel,
  maskOf,
  run,
  shrink,
  withOpacity,
  withWorkFolder,
  writePack,
} from './satellite-tools.mjs';

const SOURCE = 'https://copernicus-dem-90m.s3.amazonaws.com';
/** The elevation files have one value per 3 arc seconds, and the pictures keep that grid. */
const PER_DEGREE = 1200;
const STEP = 1 / PER_DEGREE;
const METERS_PER_PIXEL = 92.66;
const AREA = { north: 20.6, west: 97.2 };
const COLUMNS = 11;
const ROWS = 18;
/** Extra pixels around each row of tiles, so that slopes do not break at the edges. */
const MARGIN = 2;

/** Relief has no fine colors, so strong compression does not show. */
const QUALITY = 30;
const EXAGGERATION = 2.6;
/** Colors of mountains from this height on are darker by these factors. */
const HIGH_METERS = 1200;
const HIGH_TINT = [0.84, 0.88, 0.78];
/** Direction to the light, from the northwest as on most maps: east, north, up. */
const LIGHT = [-0.5, 0.5, Math.SQRT1_2];

/** The elevation of one square degree in meters, or null for open sea, which has no file. */
async function readElevation(south, west) {
  const name = `Copernicus_DSM_COG_30_N${String(south).padStart(2, '0')}_00_E${String(west).padStart(3, '0')}_00_DEM`;
  const url = `${SOURCE}/${name}/${name}.tif`;
  const packed = await cached(`${name}.0`, async () => {
    // The bucket has no file for squares without land.
    const head = await downloadIfExists(url, 0, 4096);
    if (!head) return Buffer.alloc(0);
    const start = head.readUInt32LE(4);
    const tags = new Map();
    for (let i = 0; i < head.readUInt16LE(start); i++) {
      const at = start + 2 + i * 12;
      const value =
        head.readUInt16LE(at + 2) === 3 ? head.readUInt16LE(at + 8) : head.readUInt32LE(at + 8);
      tags.set(head.readUInt16LE(at), value);
    }
    // One tile, deflate, floating point predictor.
    const layout = [256, 257, 259, 317, 322, 323].map((tag) => tags.get(tag)).join();
    if (layout !== '1200,1200,8,3,2048,2048') throw new Error(`${name}: unexpected TIFF layout`);
    return download(url, tags.get(324), tags.get(325));
  });
  if (!packed.length) return null;
  const bytes = inflateSync(packed);
  const heights = new Float32Array(PER_DEGREE * PER_DEGREE);
  const width = 2048;
  const value = Buffer.alloc(4);
  for (let row = 0; row < PER_DEGREE; row++) {
    const line = bytes.subarray(row * width * 4, (row + 1) * width * 4);
    for (let i = 1; i < line.length; i++) line[i] = (line[i] + line[i - 1]) & 255;
    // The predictor stores the highest bytes of all values first, then the next ones.
    for (let x = 0; x < PER_DEGREE; x++) {
      for (let k = 0; k < 4; k++) value[k] = line[x + k * width];
      heights[row * PER_DEGREE + x] = value.readFloatBE(0);
    }
  }
  return heights;
}

/** Colors of land and sea from the world picture, without the shores and the soft mountains in it. */
async function readColors(work) {
  const source = fileURLToPath(new URL('../public/map/relief.webp', import.meta.url));
  const target = join(work, 'world.ppm');
  await run('dwebp', ['-quiet', '-ppm', source, '-o', target]);
  const file = await readFile(target);
  const [header, width, height] = file.toString('latin1', 0, 40).match(/^P6\s(\d+)\s(\d+)\s255\s/);
  const world = file.subarray(header.length);
  const scale = Number(width) / 360;
  const left = Math.floor((AREA.west + 180) * scale) - 8;
  const top = Math.floor((90 - AREA.north) * scale) - 8;
  const columns = Math.ceil(((COLUMNS * TILE) / PER_DEGREE) * scale) + 18;
  const rows = Math.ceil(((ROWS * TILE) / PER_DEGREE) * scale) + 18;
  if (Number(height) * 2 !== Number(width)) throw new Error('unexpected world picture');

  const RADIUS = 6;
  const blur = (isWanted) => {
    const out = new Float32Array(columns * rows * 3);
    const total = [0, 0, 0, 0];
    const holes = [];
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < columns; x++) {
        const sum = [0, 0, 0, 0];
        for (let dy = -RADIUS; dy <= RADIUS; dy++)
          for (let dx = -RADIUS; dx <= RADIUS; dx++) {
            const at = ((top + y + dy) * width + left + x + dx) * 3;
            const [r, g, b] = [world[at], world[at + 1], world[at + 2]];
            if (!isWanted(r, g, b)) continue;
            const weight = Math.exp(-(dx * dx + dy * dy) / 6);
            [r, g, b, 1].forEach((v, k) => (sum[k] += v * weight));
          }
        const at = (y * columns + x) * 3;
        if (sum[3] < 1e-3) holes.push(at);
        else for (let k = 0; k < 3; k++) out[at + k] = sum[k] / sum[3];
        sum.forEach((v, k) => (total[k] += v));
      }
    for (const at of holes) for (let k = 0; k < 3; k++) out[at + k] = total[k] / total[3];
    return out;
  };
  // Shore pixels are a mix of both, so neither side takes them.
  const land = blur((r, _, b) => r > b + 8);
  const sea = blur((r, _, b) => b > r + 40);
  return (isSea, lat, lng, out) => {
    const x = (lng + 180) * scale - 0.5 - left;
    const y = (90 - lat) * scale - 0.5 - top;
    const c = Math.floor(x);
    const r = Math.floor(y);
    const colors = isSea ? sea : land;
    const at = (r * columns + c) * 3;
    const below = at + columns * 3;
    for (let k = 0; k < 3; k++)
      out[k] =
        (colors[at + k] * (1 - x + c) + colors[at + 3 + k] * (x - c)) * (1 - y + r) +
        (colors[below + k] * (1 - x + c) + colors[below + 3 + k] * (x - c)) * (y - r);
  };
}

async function buildRelief(work) {
  const width = COLUMNS * TILE;
  const height = ROWS * TILE;
  const grid = { latStep: STEP, lngStep: STEP, columns: COLUMNS, rows: ROWS, width, height };
  const colorAt = await readColors(work);
  const pixels = Buffer.alloc(width * height * 3);

  const top = Math.round(AREA.north * PER_DEGREE);
  const left = Math.round(AREA.west * PER_DEGREE);
  const squares = new Map();
  const bandWidth = width + MARGIN * 2;
  const band = new Float32Array(bandWidth * (TILE + MARGIN * 2));
  const color = [0, 0, 0];
  for (let row = 0; row < ROWS; row++) {
    const firstLine = top - row * TILE + MARGIN;
    const lastLine = firstLine - TILE - MARGIN * 2 + 1;
    const souths = new Set(
      [firstLine, lastLine].map((line) => Math.floor((line - 1) / PER_DEGREE)),
    );
    for (const key of squares.keys()) if (!souths.has(Math.floor(key / 1000))) squares.delete(key);
    const wanted = [...souths].flatMap((south) =>
      Array.from({ length: Math.ceil(width / PER_DEGREE) + 1 }, (_, i) => [south, 97 + i]),
    );
    await inParallel(wanted, 8, async ([south, west]) => {
      const key = south * 1000 + west;
      if (!squares.has(key)) squares.set(key, await readElevation(south, west));
    });
    for (let y = 0; y < TILE + MARGIN * 2; y++) {
      const line = firstLine - y - 1;
      const south = Math.floor(line / PER_DEGREE);
      const sourceRow = PER_DEGREE - 1 - (line - south * PER_DEGREE);
      for (let x = 0; x < bandWidth; x++) {
        const column = left - MARGIN + x;
        const west = Math.floor(column / PER_DEGREE);
        const square = squares.get(south * 1000 + west);
        band[y * bandWidth + x] = square
          ? square[sourceRow * PER_DEGREE + column - west * PER_DEGREE]
          : 0;
      }
    }

    for (let y = 0; y < TILE; y++) {
      const lat = AREA.north - (row * TILE + y + 0.5) * STEP;
      const metersEast = METERS_PER_PIXEL * Math.cos((lat * Math.PI) / 180);
      for (let x = 0; x < width; x++) {
        const at = (y + MARGIN) * bandWidth + x + MARGIN;
        const here = band[at];
        // The model gives every lake one exact height, which never happens on land.
        let equal = 0;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) if (band[at + dy * bandWidth + dx] === here) equal++;
        const isWater = equal >= 6;
        colorAt(isWater, lat, AREA.west + (x + 0.5) * STEP, color);
        let shade = 1;
        if (!isWater) {
          const east = ((band[at + 1] - band[at - 1]) / (2 * metersEast)) * EXAGGERATION;
          const north =
            ((band[at - bandWidth] - band[at + bandWidth]) / (2 * METERS_PER_PIXEL)) * EXAGGERATION;
          const light =
            (-east * LIGHT[0] - north * LIGHT[1] + LIGHT[2]) / Math.hypot(east, north, 1);
          shade = 0.35 + 0.65 * (Math.max(0, light) / LIGHT[2]);
          const high = Math.min(1, Math.max(0, here / HIGH_METERS));
          for (let k = 0; k < 3; k++) color[k] *= 1 - high * (1 - HIGH_TINT[k]);
        }
        const out = ((row * TILE + y) * width + x) * 3;
        for (let k = 0; k < 3; k++) pixels[out + k] = Math.min(255, Math.round(color[k] * shade));
      }
    }
  }

  const area = boundsOf(AREA, grid, 0, 0, width, height);
  const mask = await maskOf(AREA, grid, METERS_PER_PIXEL);
  const tiles = Array.from({ length: COLUMNS * ROWS }, (_, i) => {
    const x = (i % COLUMNS) * TILE;
    const y = Math.floor(i / COLUMNS) * TILE;
    const tile = Buffer.alloc(TILE * TILE * 3);
    for (let line = 0; line < TILE; line++) {
      const from = ((y + line) * width + x) * 3;
      pixels.copy(tile, line * TILE * 3, from, from + TILE * 3);
    }
    return {
      level: 'relief-tile',
      bounds: boundsOf(AREA, grid, x, y, TILE, TILE),
      area,
      pixels: withOpacity(tile, TILE, mask, x / 4, y / 4, 4),
      size: [TILE, TILE],
    };
  }).filter(({ pixels }) => pixels.some((value, i) => i % 4 === 3 && value > 0));
  const overview = withOpacity(shrink(pixels, width, height), width / 4, mask, 0, 0, 1);
  return [
    { level: 'relief', bounds: area, area, pixels: overview, size: [width / 4, height / 4] },
    ...tiles,
  ];
}

await withWorkFolder(async (work) =>
  writePack('relief-thailand-1.pack', await encodeAll(work, await buildRelief(work), QUALITY)),
);

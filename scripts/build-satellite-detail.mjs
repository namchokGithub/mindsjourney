// Packs sharper pictures of Thailand into public/map/. Run it with `pnpm satellite`.
// The whole country comes from NASA Blue Marble (500 m), the areas below from Copernicus Sentinel-2
// (10 m). It needs macOS for sips, cwebp from `brew install webp`, and downloads about 0.5 GB once.
//
// Pack file: a 32-bit little-endian length, that many bytes of JSON, then the WebP pictures.
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { inflateSync } from 'node:zlib';

const run = promisify(execFile);
const outputFile = fileURLToPath(
  new URL('../public/map/satellite-thailand-1.pack', import.meta.url),
);
const cacheDir = fileURLToPath(new URL('../node_modules/.cache/satellite/', import.meta.url));

const BLUE_MARBLE =
  'https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/bmng-topography-bathymetry/july/world.topo.bathy.200407.3x21600x21600.D1.jpg';
const SENTINEL = 'https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/47';

/** Scenes of one area share one day, so that they join without a seam. All use UTM zone 47. */
const EAST = ['P/PQ', 'P/PR', 'P/QP', 'P/QQ', 'P/QR'].map((square) => {
  const id = `47${square.replace('/', '')}`;
  return `${SENTINEL}/${square}/2025/12/S2C_${id}_20251201_0_L2A/TCI.tif`;
});
const NORTH = ['Q/MA', 'Q/MB', 'Q/NA', 'Q/NB'].map((square) => {
  const id = `47${square.replace('/', '')}`;
  return `${SENTINEL}/${square}/2025/11/S2B_${id}_20251129_0_L2A/TCI.tif`;
});
const AREAS = [
  // Bangkok, its five neighbor provinces, and Chachoengsao.
  { name: 'bangkok', south: 13.48, west: 100.0, north: 14.08, east: 101.2, scenes: EAST },
  { name: 'rayong', south: 12.52, west: 101.05, north: 12.9, east: 101.5, scenes: EAST },
  { name: 'chiang-mai', south: 18.65, west: 98.85, north: 18.95, east: 99.1, scenes: NORTH },
];
const COUNTRY = { south: 5, west: 96, north: 21, east: 107 };

const METERS_PER_PIXEL = 10;
const TILE = 1024;
const OVERVIEW_FACTOR = 4;
const QUALITY = 68;
const RAD = Math.PI / 180;
const METERS_PER_DEGREE = 111_195;

async function inParallel(items, limit, work) {
  const queue = [...items.entries()];
  const results = [];
  await Promise.all(
    Array.from({ length: limit }, async () => {
      for (let next = queue.shift(); next; next = queue.shift())
        results[next[0]] = await work(next[1]);
    }),
  );
  return results;
}

async function cached(name, load) {
  const path = join(cacheDir, name);
  try {
    return await readFile(path);
  } catch {
    const data = await load();
    // Rename last, so that a stopped run leaves no half file behind.
    await writeFile(`${path}.part`, data);
    await rename(`${path}.part`, path);
    return data;
  }
}

async function download(url, from, length) {
  const headers = length ? { range: `bytes=${from}-${from + length - 1}` } : {};
  const response = await fetch(url, { headers });
  if (response.status !== (length ? 206 : 200)) throw new Error(`${url}: HTTP ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

/** Transverse Mercator on WGS 84 for zone 47 north, in meters. Good to a few centimeters. */
function toUtm(lat, lng) {
  const a = 6_378_137;
  const e2 = 0.00669437999014;
  const ep2 = e2 / (1 - e2);
  const phi = lat * RAD;
  const sin = Math.sin(phi);
  const cos = Math.cos(phi);
  const n = a / Math.sqrt(1 - e2 * sin * sin);
  const t = Math.tan(phi) ** 2;
  const c = ep2 * cos * cos;
  const A = cos * (lng - 99) * RAD;
  const m =
    a *
    ((1 - e2 / 4 - (3 * e2 ** 2) / 64 - (5 * e2 ** 3) / 256) * phi -
      ((3 * e2) / 8 + (3 * e2 ** 2) / 32 + (45 * e2 ** 3) / 1024) * Math.sin(2 * phi) +
      ((15 * e2 ** 2) / 256 + (45 * e2 ** 3) / 1024) * Math.sin(4 * phi) -
      ((35 * e2 ** 3) / 3072) * Math.sin(6 * phi));
  const x =
    A + ((1 - t + c) * A ** 3) / 6 + ((5 - 18 * t + t * t + 72 * c - 58 * ep2) * A ** 5) / 120;
  const y =
    (A * A) / 2 +
    ((5 - t + 9 * c + 4 * c * c) * A ** 4) / 24 +
    ((61 - 58 * t + t * t + 600 * c - 330 * ep2) * A ** 6) / 720;
  return { x: 500_000 + 0.9996 * n * x, y: 0.9996 * (m + n * Math.tan(phi) * y) };
}

/** Reads the tile index of a cloud optimized GeoTIFF: 8-bit RGB, deflate, horizontal predictor. */
async function openScene(url) {
  const id = url.split('/').at(-2);
  const head = await cached(`${id}.head`, () => download(url, 0, 65_536));
  const start = head.readUInt32LE(4);
  const tags = new Map();
  for (let i = 0; i < head.readUInt16LE(start); i++) {
    const at = start + 2 + i * 12;
    tags.set(head.readUInt16LE(at), { count: head.readUInt32LE(at + 4), at: at + 8 });
  }
  const list = (tag) => {
    const { count, at } = tags.get(tag);
    const from = head.readUInt32LE(at);
    return Array.from({ length: count }, (_, i) => head.readUInt32LE(from + i * 4));
  };
  const short = (tag) => head.readUInt16LE(tags.get(tag).at);
  if (short(259) !== 8 || short(317) !== 2 || short(277) !== 3 || short(322) !== 1024)
    throw new Error(`${id}: unexpected TIFF layout`);
  const origin = head.readUInt32LE(tags.get(33922).at);
  return {
    id,
    url,
    size: short(256),
    offsets: list(324),
    lengths: list(325),
    west: head.readDoubleLE(origin + 24),
    north: head.readDoubleLE(origin + 32),
  };
}

async function readSceneTile(scene, index) {
  const packed = await cached(`${scene.id}-${index}`, () =>
    download(scene.url, scene.offsets[index], scene.lengths[index]),
  );
  const pixels = inflateSync(packed);
  const stride = 1024 * 3;
  for (let row = 0; row < 1024; row++)
    for (let i = row * stride + 3; i < (row + 1) * stride; i++)
      pixels[i] = (pixels[i] + pixels[i - 3]) & 255;
  return pixels;
}

/** Pixel size of the area, rounded up to whole tiles. The south and east edges move with it. */
function gridOf({ south, west, north, east }) {
  const latStep = METERS_PER_PIXEL / METERS_PER_DEGREE;
  const lngStep = latStep / Math.cos(((south + north) / 2) * RAD);
  const columns = Math.ceil((east - west) / lngStep / TILE);
  const rows = Math.ceil((north - south) / latStep / TILE);
  return { latStep, lngStep, columns, rows, width: columns * TILE, height: rows * TILE };
}

async function buildArea(area) {
  const { latStep, lngStep, columns, rows, width, height } = gridOf(area);
  const scenes = await Promise.all(area.scenes.map(openScene));
  const across = Math.ceil(scenes[0].size / 1024);

  // UTM is smooth, so exact positions every 64 pixels and straight lines between them are enough.
  const STEP = 64;
  const nodeColumns = width / STEP + 1;
  const nodes = Array.from({ length: nodeColumns * (height / STEP + 1) }, (_, i) =>
    toUtm(
      area.north - (Math.floor(i / nodeColumns) * STEP + 0.5) * latStep,
      area.west + ((i % nodeColumns) * STEP + 0.5) * lngStep,
    ),
  );
  const locate = (x, y) => {
    const node = Math.floor(y / STEP) * nodeColumns + Math.floor(x / STEP);
    const fx = (x % STEP) / STEP;
    const fy = (y % STEP) / STEP;
    const mix = (key) =>
      (nodes[node][key] * (1 - fx) + nodes[node + 1][key] * fx) * (1 - fy) +
      (nodes[node + nodeColumns][key] * (1 - fx) + nodes[node + nodeColumns + 1][key] * fx) * fy;
    return [mix('x'), mix('y')];
  };
  /** Position in the scene in pixels, and the distance to its edge. Negative means outside. */
  const place = ({ west, north, size }, x, y) => {
    const column = (x - west) / 10 - 0.5;
    const row = (north - y) / 10 - 0.5;
    return { column, row, edge: Math.min(column, row, size - 1 - column, size - 1 - row) };
  };

  const needed = new Set();
  for (let y = 0; y < height; y += 16)
    for (let x = 0; x < width; x += 16) {
      const [e, n] = locate(x, y);
      let isCovered = false;
      scenes.forEach((scene, i) => {
        const { column, row, edge } = place(scene, e, n);
        if (edge < -20) return;
        isCovered ||= edge > 0;
        for (const dx of [-20, 20])
          for (const dy of [-20, 20]) {
            const c = Math.min(across - 1, Math.max(0, Math.floor((column + dx) / 1024)));
            const r = Math.min(across - 1, Math.max(0, Math.floor((row + dy) / 1024)));
            needed.add(i * 1000 + r * across + c);
          }
      });
      if (!isCovered) throw new Error(`${area.name}: no scene covers part of the area`);
    }
  const sources = new Map();
  await inParallel([...needed], 8, async (key) => {
    sources.set(key, await readSceneTile(scenes[Math.floor(key / 1000)], key % 1000));
  });
  console.log(`${area.name}: ${width} x ${height} pixels from ${needed.size} source tiles`);

  const color = [0, 0, 0];
  /** Writes the bilinear color of one scene to `color`. */
  const sample = (scene, column, row) => {
    const c = Math.floor(column);
    const r = Math.floor(row);
    color.fill(0);
    for (let k = 0; k < 4; k++) {
      const sx = c + (k & 1);
      const sy = r + (k >> 1);
      const weight = (k & 1 ? column - c : 1 - column + c) * (k >> 1 ? row - r : 1 - row + r);
      const source = sources.get(scene * 1000 + (sy >> 10) * across + (sx >> 10));
      const from = ((sy & 1023) * 1024 + (sx & 1023)) * 3;
      for (let channel = 0; channel < 3; channel++)
        color[channel] += source[from + channel] * weight;
    }
  };

  // Each scene has its own haze correction. Match the average color of scenes where they overlap.
  const sums = scenes.map(() => scenes.map(() => [0, 0, 0]));
  for (let y = 8; y < height; y += 16)
    for (let x = 8; x < width; x += 16) {
      const [e, n] = locate(x, y);
      const inside = scenes.flatMap((scene, i) => {
        const { column, row, edge } = place(scene, e, n);
        if (edge < 1) return [];
        sample(i, column, row);
        return [{ i, color: [...color] }];
      });
      for (const a of inside)
        for (const b of inside) a.color.forEach((value, k) => (sums[a.i][b.i][k] += value));
    }
  const gains = [];
  const overlapOf = (i, k) => (gains[k] && i !== k ? sums[i][k][1] : 0);
  // Start with the first scene, then always take the scene that overlaps the finished ones most.
  const first = scenes.findIndex((_, i) => sums[i][i][1] > 0);
  gains[first] = [1, 1, 1];
  for (;;) {
    const [best] = scenes
      .map((_, i) => ({ i, shared: scenes.reduce((sum, _, k) => sum + overlapOf(i, k), 0) }))
      .filter(({ i, shared }) => !gains[i] && shared > 0)
      .sort((a, b) => b.shared - a.shared);
    if (!best) break;
    gains[best.i] = [0, 1, 2].map((channel) => {
      let own = 0;
      let target = 0;
      scenes.forEach((_, k) => {
        if (!overlapOf(best.i, k)) return;
        own += sums[best.i][k][channel];
        target += sums[k][best.i][channel] * gains[k][channel];
      });
      return target / own;
    });
  }

  const pixels = Buffer.alloc(width * height * 3);
  const mixed = [0, 0, 0];
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const [e, n] = locate(x, y);
      let total = 0;
      mixed.fill(0);
      for (let i = 0; i < scenes.length; i++) {
        const { column, row, edge } = place(scenes[i], e, n);
        if (edge <= 0) continue;
        // Weighting by the distance to the edge spreads every seam over the whole overlap.
        sample(i, column, row);
        total += edge;
        for (let k = 0; k < 3; k++) mixed[k] += color[k] * gains[i][k] * edge;
      }
      const at = (y * width + x) * 3;
      for (let k = 0; k < 3; k++) pixels[at + k] = Math.min(255, Math.round(mixed[k] / total));
    }

  const boundsOf = (x, y, w, h) => ({
    south: area.north - (y + h) * latStep,
    west: area.west + x * lngStep,
    north: area.north - y * latStep,
    east: area.west + (x + w) * lngStep,
  });
  const bounds = boundsOf(0, 0, width, height);
  const tiles = Array.from({ length: columns * rows }, (_, i) => {
    const x = (i % columns) * TILE;
    const y = Math.floor(i / columns) * TILE;
    const tile = Buffer.alloc(TILE * TILE * 3);
    for (let row = 0; row < TILE; row++) {
      const from = ((y + row) * width + x) * 3;
      pixels.copy(tile, row * TILE * 3, from, from + TILE * 3);
    }
    return {
      level: 'tile',
      bounds: boundsOf(x, y, TILE, TILE),
      area: bounds,
      pixels: tile,
      size: [TILE, TILE],
    };
  });
  return [
    {
      level: 'area',
      bounds,
      area: bounds,
      pixels: shrink(pixels, width, height),
      size: [width / OVERVIEW_FACTOR, height / OVERVIEW_FACTOR],
    },
    ...tiles,
  ];
}

function shrink(pixels, width, height) {
  const w = width / OVERVIEW_FACTOR;
  const h = height / OVERVIEW_FACTOR;
  const small = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      for (let channel = 0; channel < 3; channel++) {
        let sum = 0;
        for (let dy = 0; dy < OVERVIEW_FACTOR; dy++)
          for (let dx = 0; dx < OVERVIEW_FACTOR; dx++)
            sum +=
              pixels[((y * OVERVIEW_FACTOR + dy) * width + x * OVERVIEW_FACTOR + dx) * 3 + channel];
        small[(y * w + x) * 3 + channel] = Math.round(sum / OVERVIEW_FACTOR ** 2);
      }
  return small;
}

async function buildCountry(work) {
  const { south, west, north, east } = COUNTRY;
  await cached('blue-marble-d1.jpg', () => download(BLUE_MARBLE));
  // This quarter of the northern hemisphere starts at 90 E and 90 N, with 240 pixels per degree.
  const [x, y, width, height] = [west - 90, 90 - north, east - west, north - south].map(
    (v) => v * 240,
  );
  const picture = join(work, 'country.png');
  const crop = ['-c', height, width, '--cropOffset', y, x].map(String);
  await run('sips', [
    ...crop,
    '-s',
    'format',
    'png',
    join(cacheDir, 'blue-marble-d1.jpg'),
    '--out',
    picture,
  ]);
  const webp = join(work, 'country.webp');
  await run('cwebp', ['-quiet', '-q', '80', picture, '-o', webp]);
  return { level: 'country', bounds: COUNTRY, area: COUNTRY, data: await readFile(webp) };
}

await mkdir(cacheDir, { recursive: true });
const work = await mkdtemp(join(tmpdir(), 'satellite-'));
try {
  const images = [await buildCountry(work)];
  for (const area of AREAS) {
    const pictures = await buildArea(area);
    const encoded = await inParallel(
      [...pictures.entries()],
      availableParallelism(),
      async ([i, picture]) => {
        const { pixels, size, ...rest } = picture;
        const path = join(work, `${area.name}-${i}`);
        await writeFile(
          `${path}.ppm`,
          Buffer.concat([Buffer.from(`P6\n${size.join(' ')}\n255\n`), pixels]),
        );
        await run('cwebp', [
          '-quiet',
          '-q',
          String(QUALITY),
          '-m',
          '6',
          `${path}.ppm`,
          '-o',
          `${path}.webp`,
        ]);
        await rm(`${path}.ppm`);
        return { ...rest, data: await readFile(`${path}.webp`) };
      },
    );
    images.push(...encoded);
  }
  let offset = 0;
  const index = images.map(({ data, ...image }) => {
    const entry = { ...image, offset, length: data.length };
    offset += data.length;
    return entry;
  });
  const json = Buffer.from(JSON.stringify(index));
  const length = Buffer.alloc(4);
  length.writeUInt32LE(json.length);
  const pack = Buffer.concat([length, json, ...images.map(({ data }) => data)]);
  await writeFile(outputFile, pack);
  console.log(`${images.length} pictures, ${(pack.length / 1e6).toFixed(1)} MB`);
} finally {
  await rm(work, { recursive: true, force: true });
}

// Shared by the scripts that build the picture packs: downloads, Sentinel-2 files, and WebP.
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { inflateSync } from 'node:zlib';

export const run = promisify(execFile);
export const cacheDir = fileURLToPath(
  new URL('../node_modules/.cache/satellite/', import.meta.url),
);

export const TILE = 1024;
const OVERVIEW_FACTOR = 4;
const QUALITY = 68;
const OUTLINE =
  'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_admin_0_countries.geojson';
/** The pictures are solid up to the first distance from Thailand and gone at the second. */
const BORDER_FADE_KM = [4, 14];
const RAD = Math.PI / 180;
const METERS_PER_DEGREE = 111_195;

export async function inParallel(items, limit, work) {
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

export async function cached(name, load) {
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

/** Returns null for a missing file. Servers close some of many connections, so it tries again. */
export async function downloadIfExists(url, from, length) {
  const headers = length ? { range: `bytes=${from}-${from + length - 1}` } : {};
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, { headers });
      const data = Buffer.from(await response.arrayBuffer());
      if (response.status === 404) return null;
      if (response.status !== (length ? 206 : 200)) throw new Error(`HTTP ${response.status}`);
      return data;
    } catch (error) {
      if (attempt === 4) throw new Error(`${url}: ${error.message}`, { cause: error });
      await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
    }
  }
}

export async function download(url, from, length) {
  const data = await downloadIfExists(url, from, length);
  if (!data) throw new Error(`${url}: missing`);
  return data;
}

/** Transverse Mercator on WGS 84 for the northern half of a zone, in meters. Good to centimeters. */
export function toUtm(lat, lng, zone) {
  const a = 6_378_137;
  const e2 = 0.00669437999014;
  const ep2 = e2 / (1 - e2);
  const phi = lat * RAD;
  const sin = Math.sin(phi);
  const cos = Math.cos(phi);
  const n = a / Math.sqrt(1 - e2 * sin * sin);
  const t = Math.tan(phi) ** 2;
  const c = ep2 * cos * cos;
  const A = cos * (lng - (zone * 6 - 183)) * RAD;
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

/**
 * Reads the tile index of a cloud optimized GeoTIFF: 8-bit RGB, deflate, horizontal predictor.
 * Each `level` halves the size of the picture, from 10 m per pixel at level 0 to 160 m at level 4.
 */
export async function openScene(url, level = 0) {
  const id = url.split('/').at(-2);
  const head = await cached(`${id}.head`, () => download(url, 0, 65_536));
  const readTags = (start) => {
    const count = head.readUInt16LE(start);
    const tags = new Map();
    for (let i = 0; i < count; i++) {
      const at = start + 2 + i * 12;
      tags.set(head.readUInt16LE(at), { count: head.readUInt32LE(at + 4), at: at + 8 });
    }
    return { tags, next: head.readUInt32LE(start + 2 + count * 12) };
  };
  const full = readTags(head.readUInt32LE(4));
  let current = full;
  for (let i = 0; i < level; i++) current = readTags(current.next);
  const { tags } = current;
  const list = (tag) => {
    const { count, at } = tags.get(tag);
    const from = head.readUInt32LE(at);
    return Array.from({ length: count }, (_, i) => head.readUInt32LE(from + i * 4));
  };
  const short = (tag) => head.readUInt16LE(tags.get(tag).at);
  if (short(259) !== 8 || short(317) !== 2 || short(277) !== 3)
    throw new Error(`${id}: unexpected TIFF layout`);
  const origin = head.readUInt32LE(full.tags.get(33922).at);
  const size = short(256);
  const tileSize = short(322);
  return {
    id: level ? `${id}.${level}` : id,
    url,
    zone: Number(id.split('_')[1].slice(0, 2)),
    size,
    tileSize,
    across: Math.ceil(size / tileSize),
    metersPerPixel: 109_800 / size,
    offsets: list(324),
    lengths: list(325),
    west: head.readDoubleLE(origin + 24),
    north: head.readDoubleLE(origin + 32),
  };
}

export async function readSceneTile(scene, index) {
  const packed = await cached(`${scene.id}-${index}`, () =>
    download(scene.url, scene.offsets[index], scene.lengths[index]),
  );
  const pixels = inflateSync(packed);
  const stride = scene.tileSize * 3;
  for (let row = 0; row < scene.tileSize; row++)
    for (let i = row * stride + 3; i < (row + 1) * stride; i++)
      pixels[i] = (pixels[i] + pixels[i - 3]) & 255;
  return pixels;
}

/** All pixels of a scene in one buffer. Black means that the satellite did not see the ground. */
export async function readScene(scene) {
  const { size, tileSize, across } = scene;
  const pixels = Buffer.alloc(size * size * 3);
  await inParallel([...scene.offsets.keys()], 6, async (index) => {
    const tile = await readSceneTile(scene, index);
    const x = (index % across) * tileSize;
    const y = Math.floor(index / across) * tileSize;
    const width = Math.min(tileSize, size - x) * 3;
    for (let row = 0; row < Math.min(tileSize, size - y); row++)
      tile.copy(pixels, ((y + row) * size + x) * 3, row * tileSize * 3, row * tileSize * 3 + width);
  });
  return pixels;
}

/** Pixel size of the area, rounded up to whole tiles. The south and east edges move with it. */
export function gridOf({ south, west, north, east }, metersPerPixel) {
  const latStep = metersPerPixel / METERS_PER_DEGREE;
  const lngStep = latStep / Math.cos(((south + north) / 2) * RAD);
  const columns = Math.ceil((east - west) / lngStep / TILE);
  const rows = Math.ceil((north - south) / latStep / TILE);
  return { latStep, lngStep, columns, rows, width: columns * TILE, height: rows * TILE };
}

/**
 * Returns the UTM position of pixel centers. UTM is smooth, so exact positions every 64 pixels and
 * straight lines between them are enough.
 */
export function makeLocator({ north, west }, { latStep, lngStep, width, height }, zone) {
  const STEP = 64;
  const nodeColumns = width / STEP + 1;
  const nodes = Array.from({ length: nodeColumns * (height / STEP + 1) }, (_, i) =>
    toUtm(
      north - (Math.floor(i / nodeColumns) * STEP + 0.5) * latStep,
      west + ((i % nodeColumns) * STEP + 0.5) * lngStep,
      zone,
    ),
  );
  return (x, y) => {
    const node = Math.floor(y / STEP) * nodeColumns + Math.floor(x / STEP);
    const fx = (x % STEP) / STEP;
    const fy = (y % STEP) / STEP;
    const mix = (key) =>
      (nodes[node][key] * (1 - fx) + nodes[node + 1][key] * fx) * (1 - fy) +
      (nodes[node + nodeColumns][key] * (1 - fx) + nodes[node + nodeColumns + 1][key] * fx) * fy;
    return [mix('x'), mix('y')];
  };
}

/** Bounds in degrees of a rectangle of pixels. */
export const boundsOf = ({ north, west }, { latStep, lngStep }, x, y, width, height) => ({
  south: north - (y + height) * latStep,
  west: west + x * lngStep,
  north: north - y * latStep,
  east: west + (x + width) * lngStep,
});

export function shrink(pixels, width, height) {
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

/** Opacity from 0 to 255 for blocks of 4 by 4 pixels, by the distance to the land of Thailand. */
export async function maskOf(region, grid, metersPerPixel) {
  const width = grid.width / 4;
  const height = grid.height / 4;
  const latStep = grid.latStep * 4;
  const lngStep = grid.lngStep * 4;
  const world = JSON.parse(await cached('countries.geojson', () => download(OUTLINE)));
  const { geometry } = world.features.find(({ properties }) => properties.ADM0_A3 === 'THA');
  const rings = (
    geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
  ).flat();

  const FAR = 1e6;
  const distance = new Float32Array(width * height).fill(FAR);
  for (let y = 0; y < height; y++) {
    const lat = region.north - (y + 0.5) * latStep;
    const crossings = [];
    for (const ring of rings)
      for (let i = 1; i < ring.length; i++) {
        const [lng1, lat1] = ring[i - 1];
        const [lng2, lat2] = ring[i];
        if (lat1 > lat !== lat2 > lat)
          crossings.push(lng1 + ((lat - lat1) / (lat2 - lat1)) * (lng2 - lng1));
      }
    crossings.sort((a, b) => a - b);
    for (let i = 0; i + 1 < crossings.length; i += 2) {
      const from = Math.max(0, Math.ceil((crossings[i] - region.west) / lngStep - 0.5));
      const to = Math.min(width - 1, (crossings[i + 1] - region.west) / lngStep - 0.5);
      for (let x = from; x <= to; x++) distance[y * width + x] = 0;
    }
  }
  // Two passes over the grid spread the distance in pixels, close enough to a straight line.
  const relax = (at, x, y, dx, dy) => {
    if (x + dx < 0 || x + dx >= width || y + dy < 0 || y + dy >= height) return;
    const next = distance[at + dy * width + dx] + (dx && dy ? Math.SQRT2 : 1);
    if (next < distance[at]) distance[at] = next;
  };
  for (let i = 0; i < width * height; i++)
    for (const [dx, dy] of [
      [-1, 0],
      [0, -1],
      [-1, -1],
      [1, -1],
    ])
      relax(i, i % width, Math.floor(i / width), dx, dy);
  for (let i = width * height - 1; i >= 0; i--)
    for (const [dx, dy] of [
      [1, 0],
      [0, 1],
      [1, 1],
      [-1, 1],
    ])
      relax(i, i % width, Math.floor(i / width), dx, dy);

  const [solid, gone] = BORDER_FADE_KM.map((km) => (km * 1000) / (metersPerPixel * 4));
  const mask = Uint8Array.from(distance, (value) => {
    const t = Math.min(1, Math.max(0, (gone - value) / (gone - solid)));
    return Math.round(255 * t * t * (3 - 2 * t));
  });
  return { mask, width };
}

/** Adds the opacity to a rectangle of colors. `scale` is the number of its pixels per mask block. */
export function withOpacity(colors, columns, { mask, width }, left, top, scale) {
  const count = colors.length / 3;
  const out = Buffer.alloc(count * 4);
  for (let i = 0; i < count; i++) {
    colors.copy(out, i * 4, i * 3, i * 3 + 3);
    const x = left + Math.floor((i % columns) / scale);
    const y = top + Math.floor(i / columns / scale);
    out[i * 4 + 3] = mask[y * width + x];
  }
  return out;
}

/** Runs `build` with a temporary folder and removes the folder at the end. */
export async function withWorkFolder(build) {
  await mkdir(cacheDir, { recursive: true });
  const work = await mkdtemp(join(tmpdir(), 'satellite-'));
  try {
    return await build(work);
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

/** Turns the RGB or RGBA `pixels` of each picture into WebP `data`. */
export async function encodeAll(work, pictures, quality = QUALITY) {
  return inParallel([...pictures.entries()], availableParallelism(), async ([i, picture]) => {
    const { pixels, size, ...rest } = picture;
    const path = join(work, String(i));
    const [width, height] = size;
    const hasOpacity = pixels.length === width * height * 4;
    // cwebp misreads some pictures when the header is on one line.
    const header = hasOpacity
      ? `P7\nWIDTH ${width}\nHEIGHT ${height}\nDEPTH 4\nMAXVAL 255\nTUPLTYPE RGB_ALPHA\nENDHDR\n`
      : `P6\n${width} ${height}\n255\n`;
    await writeFile(`${path}.ppm`, Buffer.concat([Buffer.from(header), pixels]));
    await run('cwebp', [
      '-quiet',
      '-q',
      String(quality),
      '-m',
      '6',
      `${path}.ppm`,
      '-o',
      `${path}.webp`,
    ]);
    await rm(`${path}.ppm`);
    return { ...rest, data: await readFile(`${path}.webp`) };
  });
}

/** Pack file: a 32-bit little-endian length, that many bytes of JSON, then the WebP pictures. */
export async function writePack(name, images) {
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
  await writeFile(fileURLToPath(new URL(`../public/map/${name}`, import.meta.url)), pack);
  console.log(`${name}: ${images.length} pictures, ${(pack.length / 1e6).toFixed(1)} MB`);
}

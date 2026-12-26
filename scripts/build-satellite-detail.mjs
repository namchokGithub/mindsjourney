// Packs sharper pictures of Thailand into public/map/. Run it with `pnpm satellite`.
// The whole country comes from NASA Blue Marble (500 m), the areas below from Copernicus Sentinel-2
// (10 m). It needs macOS for sips, cwebp from `brew install webp`, and downloads about 0.5 GB once.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  TILE,
  boundsOf,
  cacheDir,
  cached,
  download,
  encodeAll,
  gridOf,
  inParallel,
  makeLocator,
  openScene,
  readSceneTile,
  run,
  shrink,
  withWorkFolder,
  writePack,
} from './satellite-tools.mjs';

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
async function buildArea(area) {
  const grid = gridOf(area, METERS_PER_PIXEL);
  const { columns, rows, width, height } = grid;
  const scenes = await Promise.all(area.scenes.map((url) => openScene(url)));
  const { across } = scenes[0];
  const locate = makeLocator(area, grid, 47);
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

  const bounds = boundsOf(area, grid, 0, 0, width, height);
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
      bounds: boundsOf(area, grid, x, y, TILE, TILE),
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
      size: [width / 4, height / 4],
    },
    ...tiles,
  ];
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

await withWorkFolder(async (work) => {
  const images = [await buildCountry(work)];
  for (const area of AREAS) images.push(...(await encodeAll(work, await buildArea(area))));
  await writePack('satellite-thailand-1.pack', images);
});

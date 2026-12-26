// Builds nearly cloud-free 40 m pictures of a region of Thailand from Copernicus Sentinel-2 scenes.
// Thailand's outline comes from Natural Earth. Run it with `pnpm satellite`. It needs cwebp, and downloads about 2 GB per region once.
//
// No single day is clear everywhere. For each pixel this averages the days that are close to a
// value just below the median, so a cloud or a shadow that is there on one day disappears.
import {
  TILE,
  boundsOf,
  cached,
  download,
  encodeAll,
  gridOf,
  inParallel,
  makeLocator,
  openScene,
  readScene,
  shrink,
  withWorkFolder,
  writePack,
} from './satellite-tools.mjs';

/** The dry season of one winter, so that fields have about the same color on all days. */
const PERIOD = '2025-11-15T00:00:00Z/2026-02-15T00:00:00Z';
const REGIONS = [{ name: 'east', south: 11.55, west: 100.6, north: 14.45, east: 102.95 }];

const OUTLINE =
  'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_admin_0_countries.geojson';
/** The pictures are solid up to the first distance from Thailand and gone at the second. */
const BORDER_FADE_KM = [4, 14];
const SEARCH = 'https://earth-search.aws.element84.com/v1/search';
const MAX_CLOUD_PERCENT = 25;
/** Days that each pixel should have. Clouds on two of them then do no harm. */
const DAYS = 5;
const METERS_PER_PIXEL = 40;
/** Levels of the source files. Level 4 has 160 m per pixel and is enough to compare colors. */
const LEVEL = 2;
const COARSE_LEVEL = 4;
const COARSE_STEP = 8;
/** More rounds hide seams better, but the color then drifts from one end of the region to the other. */
const COLOR_ROUNDS = 2;
/** Scenes overlap by 10 km. They fade in over this distance from their edge. */
const FADE_PIXELS = 220;

async function search(region, bounds) {
  const data = await cached(`search-${region.name}.json`, async () => {
    const found = [];
    let body = {
      collections: ['sentinel-2-l2a'],
      bbox: [bounds.west, bounds.south, bounds.east, bounds.north],
      datetime: PERIOD,
      limit: 250,
      query: { 'eo:cloud_cover': { lt: MAX_CLOUD_PERCENT } },
    };
    while (body) {
      const response = await fetch(SEARCH, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!response.ok) throw new Error(`Search: HTTP ${response.status}`);
      const { features, links } = await response.json();
      for (const { properties, assets } of features)
        found.push({
          square: properties['grid:code'],
          cloud: properties['eo:cloud_cover'],
          url: assets.visual.href,
        });
      body = links.find(({ rel }) => rel === 'next')?.body;
    }
    return Buffer.from(JSON.stringify(found));
  });
  return JSON.parse(data);
}

/** Takes the clearest scenes of each square until every part of it has enough days. */
async function chooseScenes(candidates) {
  const squares = Map.groupBy(candidates, ({ square }) => square);
  const chosen = await inParallel([...squares.values()], 4, async (scenes) => {
    const days = new Uint8Array(100 * 100);
    const picked = [];
    for (const { url } of scenes.sort((a, b) => a.cloud - b.cloud || (a.url < b.url ? -1 : 1))) {
      if (days.every((count) => count >= DAYS)) break;
      const coarse = await openScene(url, COARSE_LEVEL);
      const pixels = await readScene(coarse);
      const sees = days.map((_, i) => {
        const x = Math.floor((((i % 100) + 0.5) / 100) * coarse.size);
        const y = Math.floor(((Math.floor(i / 100) + 0.5) / 100) * coarse.size);
        return pixels[(y * coarse.size + x) * 3 + 1] > 0 ? 1 : 0;
      });
      const isUseful = sees.reduce((sum, seen, i) => sum + (days[i] < DAYS ? seen : 0), 0) > 200;
      if (!isUseful) continue;
      sees.forEach((seen, i) => (days[i] += seen));
      picked.push({ url, coarse, coarsePixels: pixels });
    }
    return picked;
  });
  return chosen.flat();
}

/**
 * Writes the color of the scene at a UTM position to `out`. Returns the distance to the edge of the
 * scene in pixels, or 0 without data there.
 */
function sample({ west, north, size, metersPerPixel }, pixels, x, y, out, at) {
  const column = (x - west) / metersPerPixel - 0.5;
  const row = (north - y) / metersPerPixel - 0.5;
  const c = Math.floor(column);
  const r = Math.floor(row);
  if (c < 0 || r < 0 || c >= size - 1 || r >= size - 1) return 0;
  const a = (r * size + c) * 3;
  const b = a + size * 3;
  // Next to the edge of the data, a mix with black would leave a dark line.
  if (!pixels[a + 1] || !pixels[a + 4] || !pixels[b + 1] || !pixels[b + 4]) return 0;
  const fx = column - c;
  const fy = row - r;
  for (let k = 0; k < 3; k++)
    out[at + k] =
      (pixels[a + k] * (1 - fx) + pixels[a + 3 + k] * fx) * (1 - fy) +
      (pixels[b + k] * (1 - fx) + pixels[b + 3 + k] * fx) * fy;
  return Math.max(0.5, Math.min(column, row, size - 1 - column, size - 1 - row));
}

/** Sorts the values and returns the one at `share`, where 0.5 is the median. */
function pick(values, count, share) {
  for (let i = 1; i < count; i++) {
    const value = values[i];
    let k = i - 1;
    for (; k >= 0 && values[k] > value; k--) values[k + 1] = values[k];
    values[k + 1] = value;
  }
  return values[Math.floor((count - 1) * share)];
}

const sorted = new Float32Array(64);

/** Clouds are bright, and more common than shadows, so the best guess is below the median. */
const CLEAR_SHARE = 0.35;

/** Average of the days that are close to the best guess. */
function typical(values, weights, count) {
  for (let i = 0; i < count; i++) sorted[i] = values[i];
  const middle = pick(sorted, count, CLEAR_SHARE);
  const tolerance = 6 + middle * 0.18;
  let sum = 0;
  let total = 0;
  for (let i = 0; i < count; i++) {
    if (Math.abs(values[i] - middle) > tolerance) continue;
    sum += values[i] * weights[i];
    total += weights[i];
  }
  return sum / total;
}

/** Haze changes from day to day. Finds the factor per color that brings each scene to the median. */
function matchColors(scenes, grid, locators) {
  const width = Math.floor(grid.width / COARSE_STEP);
  const height = Math.floor(grid.height / COARSE_STEP);
  const seen = scenes.map(({ coarse, coarsePixels }) => {
    const colors = new Float32Array(width * height * 3);
    const cells = [];
    for (let i = 0; i < width * height; i++) {
      const [x, y] = locators[coarse.zone](
        (i % width) * COARSE_STEP,
        Math.floor(i / width) * COARSE_STEP,
      );
      if (sample(coarse, coarsePixels, x, y, colors, i * 3)) cells.push(i);
    }
    return { colors, cells };
  });
  const byCell = Array.from({ length: width * height }, () => []);
  seen.forEach(({ cells }, scene) => cells.forEach((cell) => byCell[cell].push(scene)));

  let gains = scenes.map(() => [1, 1, 1]);
  const values = new Float32Array(64);
  for (let round = 0; round < COLOR_ROUNDS; round++) {
    const target = new Float32Array(width * height * 3);
    byCell.forEach((list, cell) => {
      for (let k = 0; k < 3; k++) {
        list.forEach(
          (scene, i) => (values[i] = seen[scene].colors[cell * 3 + k] * gains[scene][k]),
        );
        target[cell * 3 + k] = list.length ? pick(values, list.length, 0.5) : 0;
      }
    });
    gains = seen.map(({ colors, cells }) =>
      [0, 1, 2].map((k) => {
        const ratios = [];
        for (const cell of cells) {
          const own = colors[cell * 3 + k];
          if (own > 12) ratios.push(target[cell * 3 + k] / own);
        }
        return ratios.length ? ratios.sort((a, b) => a - b)[ratios.length >> 1] : 1;
      }),
    );
    // Keep the overall brightness, which would otherwise drift with every round.
    for (let k = 0; k < 3; k++) {
      const mean = gains.reduce((sum, gain) => sum + gain[k], 0) / gains.length;
      for (const gain of gains) gain[k] /= mean;
    }
  }
  return gains;
}

/** Opacity from 0 to 255 for blocks of 4 by 4 pixels, by the distance to the land of Thailand. */
async function maskOf(region, grid) {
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

  const [solid, gone] = BORDER_FADE_KM.map((km) => (km * 1000) / (METERS_PER_PIXEL * 4));
  const mask = Uint8Array.from(distance, (value) => {
    const t = Math.min(1, Math.max(0, (gone - value) / (gone - solid)));
    return Math.round(255 * t * t * (3 - 2 * t));
  });
  return { mask, width };
}

/** Adds the opacity to a rectangle of colors. `scale` is the number of its pixels per mask block. */
function withOpacity(colors, columns, { mask, width }, left, top, scale) {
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

async function buildRegion(region) {
  const grid = gridOf(region, METERS_PER_PIXEL);
  const { columns, rows, width, height } = grid;
  const bounds = boundsOf(region, grid, 0, 0, width, height);
  const scenes = await chooseScenes(await search(region, bounds));
  const zones = [...new Set(scenes.map(({ coarse }) => coarse.zone))];
  const locators = Object.fromEntries(zones.map((zone) => [zone, makeLocator(region, grid, zone)]));
  const gains = matchColors(scenes, grid, locators);
  console.log(`${region.name}: ${width} x ${height} pixels from ${scenes.length} scenes`);

  const pixels = Buffer.alloc(width * height * 3);
  const loaded = new Map();
  let missing = 0;
  const colors = new Float32Array(3);
  const values = [0, 1, 2].map(() => new Float32Array(64));
  const weights = new Float32Array(64);
  for (let row = 0; row < rows; row++) {
    // Work from north to south and hold only the scenes of this row, about 25 MB each.
    const corners = (zone) =>
      [0, width - 1].flatMap((x) =>
        [row * TILE, (row + 1) * TILE - 1].map((y) => locators[zone](x, y)[1]),
      );
    const active = scenes.flatMap(({ url, coarse }, i) => {
      const ys = corners(coarse.zone);
      const reaches =
        coarse.north > Math.min(...ys) - 1000 && coarse.north - 109_800 < Math.max(...ys) + 1000;
      return reaches ? [{ url, i }] : [];
    });
    const urls = new Set(active.map(({ url }) => url));
    for (const url of loaded.keys()) if (!urls.has(url)) loaded.delete(url);
    await inParallel(active, 4, async ({ url }) => {
      if (loaded.has(url)) return;
      const scene = await openScene(url, LEVEL);
      loaded.set(url, { scene, pixels: await readScene(scene) });
    });

    const ready = active.map(({ url, i }) => ({ ...loaded.get(url), gain: gains[i] }));
    for (let y = row * TILE; y < (row + 1) * TILE; y++)
      for (let x = 0; x < width; x++) {
        const at = zones.map((zone) => locators[zone](x, y));
        let count = 0;
        for (const { scene, pixels: source, gain } of ready) {
          const [e, n] = at[zones.indexOf(scene.zone)];
          const edge = sample(scene, source, e, n, colors, 0);
          if (!edge) continue;
          weights[count] = Math.min(1, edge / FADE_PIXELS);
          for (let k = 0; k < 3; k++) values[k][count] = colors[k] * gain[k];
          count++;
        }
        if (!count) {
          missing++;
          continue;
        }
        for (let k = 0; k < 3; k++)
          pixels[(y * width + x) * 3 + k] = Math.min(
            255,
            Math.round(typical(values[k], weights, count)),
          );
      }
  }
  if (missing) console.log(`${region.name}: ${missing} pixels without a picture`);

  const mask = await maskOf(region, grid);
  const tiles = Array.from({ length: columns * rows }, (_, i) => {
    const x = (i % columns) * TILE;
    const y = Math.floor(i / columns) * TILE;
    const tile = Buffer.alloc(TILE * TILE * 3);
    for (let line = 0; line < TILE; line++) {
      const from = ((y + line) * width + x) * 3;
      pixels.copy(tile, line * TILE * 3, from, from + TILE * 3);
    }
    return {
      level: 'region-tile',
      bounds: boundsOf(region, grid, x, y, TILE, TILE),
      area: bounds,
      pixels: withOpacity(tile, TILE, mask, x / 4, y / 4, 4),
      size: [TILE, TILE],
    };
  }).filter(({ pixels }) => pixels.some((value, i) => i % 4 === 3 && value > 0));
  const overview = withOpacity(shrink(pixels, width, height), width / 4, mask, 0, 0, 1);
  return [
    { level: 'region', bounds, area: bounds, pixels: overview, size: [width / 4, height / 4] },
    ...tiles,
  ];
}

for (const region of REGIONS)
  await withWorkFolder(async (work) => {
    await writePack(
      `satellite-${region.name}-1.pack`,
      await encodeAll(work, await buildRegion(region)),
    );
  });

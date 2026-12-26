/** Degrees. */
export type Bounds = { south: number; west: number; north: number; east: number };

/**
 * `country` is 500 m per pixel, `area` is 40 m, and a `tile` is a part of an area at 10 m.
 * `area` holds the bounds of the whole picture that the tile belongs to.
 */
export type PackImage = {
  level: 'country' | 'area' | 'tile';
  bounds: Bounds;
  area: Bounds;
  picture: Blob;
};

/** Raise the number in the file name when the content changes, so that browsers load it again. */
const PACK_URL = `${import.meta.env.BASE_URL}map/satellite-thailand-1.pack`;
const CACHE_NAME = 'mindsjourney-satellite';

/** Reads the format that scripts/build-satellite-detail.mjs writes. */
export async function readPack(pack: Blob): Promise<PackImage[]> {
  const jsonLength = new DataView(await pack.slice(0, 4).arrayBuffer()).getUint32(0, true);
  const start = 4 + jsonLength;
  const index = JSON.parse(await pack.slice(4, start).text()) as (Omit<PackImage, 'picture'> & {
    offset: number;
    length: number;
  })[];
  return index.map(({ level, bounds, area, offset, length }) => ({
    level,
    bounds,
    area,
    picture: pack.slice(start + offset, start + offset + length, 'image/webp'),
  }));
}

async function download(): Promise<Response> {
  const response = await fetch(PACK_URL);
  if (!response.ok) throw new Error(`Satellite pictures are missing (${response.status})`);
  return response;
}

/**
 * Loads all pictures at once and keeps them for offline use. Loading single tiles would tell the
 * web host which places the user looks at.
 */
export async function loadPack(): Promise<PackImage[]> {
  // Browsers offer the cache only over HTTPS and on localhost.
  if (!('caches' in globalThis)) return readPack(await (await download()).blob());
  const cache = await caches.open(CACHE_NAME);
  const saved = await cache.match(PACK_URL);
  if (saved) return readPack(await saved.blob());
  const response = await download();
  const copy = response.clone();
  const pack = await response.blob();
  try {
    await Promise.all((await cache.keys()).map((old) => cache.delete(old)));
    await cache.put(PACK_URL, copy);
  } catch {
    // Without space for the copy the pictures still work until the page closes.
  }
  return readPack(pack);
}

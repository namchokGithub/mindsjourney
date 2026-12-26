/** Degrees. */
export type Bounds = { south: number; west: number; north: number; east: number };

/**
 * From coarse to sharp, in meters per pixel: `country` 500, `region` 160, `region-tile` 40, `area`
 * 40, and `tile` 10. Regions cover several provinces and areas cover a city. The field `area` holds
 * the bounds of the whole picture that a tile belongs to. The Geo style has `relief` at 370 and
 * `relief-tile` at 93.
 */
export type PackImage = {
  level: 'country' | 'region' | 'region-tile' | 'area' | 'tile' | 'relief' | 'relief-tile';
  bounds: Bounds;
  area: Bounds;
  picture: Blob;
};

/** Raise the number in a file name when the content changes, so that browsers load it again. */
const PACKS = {
  geo: ['relief-thailand-1.pack'],
  satellite: ['satellite-thailand-1.pack', 'satellite-east-1.pack'],
};
export type SharpStyleName = keyof typeof PACKS;
const urlOf = (name: string) => `${import.meta.env.BASE_URL}map/${name}`;
const CACHE_NAME = 'mindsjourney-satellite';

/** Reads the format that `writePack` in scripts/satellite-tools.mjs writes. */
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

async function download(url: string): Promise<Response> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Map pictures are missing (${response.status})`);
  return response;
}

async function loadPack(url: string): Promise<PackImage[]> {
  // Browsers offer the cache only over HTTPS and on localhost.
  if (!('caches' in globalThis)) return readPack(await (await download(url)).blob());
  const cache = await caches.open(CACHE_NAME);
  const saved = await cache.match(url);
  if (saved) return readPack(await saved.blob());
  const response = await download(url);
  const copy = response.clone();
  const pack = await response.blob();
  try {
    await cache.put(url, copy);
  } catch {
    // Without space for the copy the pictures still work until the page closes.
  }
  return readPack(pack);
}

async function deleteOldPacks() {
  if (!('caches' in globalThis)) return;
  const cache = await caches.open(CACHE_NAME);
  const current = Object.values(PACKS).flat().map(urlOf);
  for (const { url } of await cache.keys())
    if (!current.includes(new URL(url).pathname)) await cache.delete(url);
}

/**
 * Loads all packs of a map style and keeps them for offline use. `onLoad` gets the pictures of each pack as soon
 * as it is there. Loading single tiles, or only the pack that is in view, would tell the web host
 * which places the user looks at.
 */
export async function loadPacks(
  style: SharpStyleName,
  onLoad: (images: PackImage[]) => void,
): Promise<void> {
  // One missing pack must not stop the others.
  await Promise.allSettled(PACKS[style].map(async (name) => onLoad(await loadPack(urlOf(name)))));
  await deleteOldPacks().catch(() => undefined);
}

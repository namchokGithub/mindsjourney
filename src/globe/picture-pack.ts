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
/** A web host that compresses a file does not say how long it is, so the app knows the sizes. */
export const PACK_BYTES: Record<string, number> = {
  'relief-thailand-1.pack': 6_194_121,
  'satellite-thailand-1.pack': 19_984_448,
  'satellite-east-1.pack': 4_542_545,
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

type OnBytes = (loadedBytes: number) => void;

async function download(url: string, signal: AbortSignal, onBytes: OnBytes): Promise<Blob> {
  onBytes(0);
  const response = await fetch(url, { signal });
  if (!response.ok || !response.body)
    throw new Error(`Map pictures are missing (${response.status})`);
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let loadedBytes = 0;
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return new Blob(chunks);
    chunks.push(value);
    loadedBytes += value.length;
    onBytes(loadedBytes);
  }
}

async function loadPack(url: string, signal: AbortSignal, onBytes: OnBytes): Promise<PackImage[]> {
  // Browsers offer the cache only over HTTPS and on localhost.
  if (!('caches' in globalThis)) return readPack(await download(url, signal, onBytes));
  const cache = await caches.open(CACHE_NAME);
  const saved = await cache.match(url);
  if (saved) return readPack(await saved.blob());
  const pack = await download(url, signal, onBytes);
  try {
    await cache.put(url, new Response(pack));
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
 * which places the user looks at. `onProgress` runs only when a pack comes from the network. Returns
 * whether every pack is there.
 */
export async function loadPacks(
  style: SharpStyleName,
  options: {
    signal: AbortSignal;
    onLoad: (images: PackImage[]) => void;
    onProgress: (loadedBytes: number, totalBytes: number) => void;
  },
): Promise<boolean> {
  const { signal, onLoad, onProgress } = options;
  const names = PACKS[style];
  const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
  const totalBytes = sum(names.map((name) => PACK_BYTES[name]));
  const loaded = names.map(() => 0);
  // One missing pack must not stop the others.
  const results = await Promise.allSettled(
    names.map(async (name, i) => {
      const images = await loadPack(urlOf(name), signal, (bytes) => {
        loaded[i] = bytes;
        onProgress(sum(loaded), totalBytes);
      });
      loaded[i] = PACK_BYTES[name];
      onLoad(images);
    }),
  );
  await deleteOldPacks().catch(() => undefined);
  return results.every(({ status }) => status === 'fulfilled');
}

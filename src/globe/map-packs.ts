/** Raise the number in a file name when the content changes, so that browsers load it again. */
const PACKS = {
  geo: ['relief-thailand-1.pack'],
  satellite: ['satellite-thailand-1.pack', 'satellite-east-1.pack'],
  roads: ['streets-thailand-main-1.pack'],
  streets: ['streets-thailand-local-1.pack'],
  poi: ['places-thailand-1.pack'],
  regions: ['regions-world-1.pack'],
};
export type PackGroup = keyof typeof PACKS;
/** A web host that compresses a file does not say how long it is, so the app knows the sizes. */
export const PACK_BYTES: Record<string, number> = {
  'relief-thailand-1.pack': 6_194_121,
  'satellite-thailand-1.pack': 19_984_448,
  'satellite-east-1.pack': 4_542_545,
  'streets-thailand-main-1.pack': 3_687_777,
  'streets-thailand-local-1.pack': 33_996_134,
  'places-thailand-1.pack': 2_899_005,
  'regions-world-1.pack': 2_398_657,
};
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
export const bytesOf = (group: PackGroup) => sum(PACKS[group].map((name) => PACK_BYTES[name]));
const urlOf = (name: string) => `${import.meta.env.BASE_URL}map/${name}`;
const CACHE_NAME = 'mindsjourney-satellite';

type OnBytes = (loadedBytes: number) => void;

async function download(url: string, signal: AbortSignal, onBytes: OnBytes): Promise<Blob> {
  onBytes(0);
  const response = await fetch(url, { signal });
  if (!response.ok || !response.body) throw new Error(`A map pack is missing (${response.status})`);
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

async function loadPack(url: string, signal: AbortSignal, onBytes: OnBytes): Promise<Blob> {
  // Browsers offer the cache only over HTTPS and on localhost.
  if (!('caches' in globalThis)) return download(url, signal, onBytes);
  const cache = await caches.open(CACHE_NAME);
  const saved = await cache.match(url);
  if (saved) return saved.blob();
  const pack = await download(url, signal, onBytes);
  try {
    await cache.put(url, new Response(pack));
  } catch {
    // Without space for the copy the pack still works until the page closes.
  }
  return pack;
}

/** The groups that work without a network. */
export async function findSavedGroups(): Promise<PackGroup[]> {
  if (!('caches' in globalThis)) return [];
  const cache = await caches.open(CACHE_NAME);
  const saved = new Set((await cache.keys()).map(({ url }) => new URL(url).pathname));
  return (Object.keys(PACKS) as PackGroup[]).filter((group) =>
    PACKS[group].every((name) => saved.has(urlOf(name))),
  );
}

async function deleteOldPacks() {
  if (!('caches' in globalThis)) return;
  const cache = await caches.open(CACHE_NAME);
  const current = Object.values(PACKS).flat().map(urlOf);
  for (const { url } of await cache.keys())
    if (!current.includes(new URL(url).pathname)) await cache.delete(url);
}

/**
 * Loads all packs of a group and keeps them for offline use. `onLoad` gets each pack as soon
 * as it is there. Loading single tiles, or only the pack that is in view, would tell the web host
 * which places the user looks at. `onProgress` runs only when a pack comes from the network. Returns
 * whether every pack is there.
 */
export async function loadPacks(
  group: PackGroup,
  options: {
    signal: AbortSignal;
    onLoad: (pack: Blob) => Promise<void>;
    onProgress: (loadedBytes: number, totalBytes: number) => void;
  },
): Promise<boolean> {
  const { signal, onLoad, onProgress } = options;
  const names = PACKS[group];
  const totalBytes = bytesOf(group);
  const loaded = names.map(() => 0);
  // One missing pack must not stop the others.
  const results = await Promise.allSettled(
    names.map(async (name, i) => {
      const pack = await loadPack(urlOf(name), signal, (bytes) => {
        loaded[i] = bytes;
        onProgress(sum(loaded), totalBytes);
      });
      loaded[i] = PACK_BYTES[name];
      await onLoad(pack);
    }),
  );
  await deleteOldPacks().catch(() => undefined);
  return results.every(({ status }) => status === 'fulfilled');
}

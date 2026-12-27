import { statSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import { PACK_BYTES, loadPacks, readPack } from './picture-pack';

afterEach(() => vi.unstubAllGlobals());

function emptyPack() {
  const json = new TextEncoder().encode('[]');
  const length = new Uint8Array(4);
  new DataView(length.buffer).setUint32(0, json.length, true);
  return new Blob([length, json]);
}

it('knows the size of every pack', () => {
  for (const [name, bytes] of Object.entries(PACK_BYTES))
    expect(statSync(`public/map/${name}`).size).toBe(bytes);
});

it('reports the bytes of all packs together', async () => {
  vi.stubGlobal('fetch', async () => new Response(emptyPack()));
  const progress: number[][] = [];
  const isComplete = await loadPacks('satellite', {
    signal: new AbortController().signal,
    onLoad: () => undefined,
    onProgress: (...bytes) => progress.push(bytes),
  });
  expect(isComplete).toBe(true);
  expect(progress[0]).toEqual([0, 19_984_448 + 4_542_545]);
  expect(Math.max(...progress.map(([loaded]) => loaded))).toBeGreaterThan(0);
});

it('uses the packs that arrive and tells that one is missing', async () => {
  vi.stubGlobal('fetch', async (url: string) =>
    url.includes('east') ? new Response(null, { status: 404 }) : new Response(emptyPack()),
  );
  const onLoad = vi.fn();
  const isComplete = await loadPacks('satellite', {
    signal: new AbortController().signal,
    onLoad,
    onProgress: () => undefined,
  });
  expect(isComplete).toBe(false);
  expect(onLoad).toHaveBeenCalledTimes(1);
});

it('cuts every picture out of the pack', async () => {
  const bounds = { south: 1, west: 2, north: 3, east: 4 };
  const index = [
    { level: 'country', bounds, area: bounds, offset: 0, length: 5 },
    { level: 'tile', bounds, area: bounds, offset: 5, length: 3 },
  ];
  const json = new TextEncoder().encode(JSON.stringify(index));
  const length = new Uint8Array(4);
  new DataView(length.buffer).setUint32(0, json.length, true);
  const images = await readPack(new Blob([length, json, 'worldcit']));
  expect(images.map(({ level }) => level)).toEqual(['country', 'tile']);
  expect(await Promise.all(images.map(({ picture }) => picture.text()))).toEqual(['world', 'cit']);
});

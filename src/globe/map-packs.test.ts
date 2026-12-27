import { statSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import { PACK_BYTES, loadPacks } from './map-packs';

afterEach(() => vi.unstubAllGlobals());

it('knows the size of every pack', () => {
  for (const [name, bytes] of Object.entries(PACK_BYTES))
    expect(statSync(`public/map/${name}`).size).toBe(bytes);
});

it('reports the bytes of all packs together', async () => {
  vi.stubGlobal('fetch', async () => new Response('pack'));
  const progress: number[][] = [];
  const isComplete = await loadPacks('satellite', {
    signal: new AbortController().signal,
    onLoad: async () => undefined,
    onProgress: (...bytes) => progress.push(bytes),
  });
  expect(isComplete).toBe(true);
  expect(progress[0]).toEqual([0, 19_984_448 + 4_542_545]);
  expect(Math.max(...progress.map(([loaded]) => loaded))).toBeGreaterThan(0);
});

it('uses the packs that arrive and tells that one is missing', async () => {
  vi.stubGlobal('fetch', async (url: string) =>
    url.includes('east') ? new Response(null, { status: 404 }) : new Response('pack'),
  );
  const onLoad = vi.fn(async () => undefined);
  const isComplete = await loadPacks('satellite', {
    signal: new AbortController().signal,
    onLoad,
    onProgress: () => undefined,
  });
  expect(isComplete).toBe(false);
  expect(onLoad).toHaveBeenCalledTimes(1);
});

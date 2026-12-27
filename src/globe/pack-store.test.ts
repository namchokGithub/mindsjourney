import { afterEach, expect, it, vi } from 'vitest';
import { packStateOf, refreshSavedPacks, usePackStore } from './pack-store';

afterEach(() => vi.unstubAllGlobals());

const stubCache = (names: string[]) =>
  vi.stubGlobal('caches', {
    open: async () => ({
      keys: async () => names.map((name) => ({ url: `http://localhost/map/${name}` })),
    }),
  });

it('counts a group as saved only when all its packs are on the device', async () => {
  stubCache(['satellite-thailand-1.pack', 'places-thailand-1.pack']);
  await refreshSavedPacks();
  expect(usePackStore.getState().saved).toEqual(['poi']);

  stubCache(['satellite-thailand-1.pack', 'satellite-east-1.pack']);
  await refreshSavedPacks();
  expect(usePackStore.getState().saved).toEqual(['satellite']);
});

it('has no saved groups in a browser without a cache', async () => {
  vi.stubGlobal('caches', undefined);
  await refreshSavedPacks();
  expect(usePackStore.getState().saved).toEqual([]);
});

it('tells apart what works offline, what needs a network, and what is on its way', () => {
  const idle = { download: undefined, isSaved: false, isOnline: true };
  expect(packStateOf(idle)).toBe('missing');
  expect(packStateOf({ ...idle, isOnline: false })).toBe('unreachable');
  expect(packStateOf({ ...idle, isSaved: true, isOnline: false })).toBe('saved');
  expect(packStateOf({ ...idle, download: { status: 'failed' } })).toBe('failed');
  const download = { status: 'loading', loadedBytes: 1, totalBytes: 2 } as const;
  expect(packStateOf({ ...idle, download })).toBe('loading');
});

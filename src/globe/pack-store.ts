import { create } from 'zustand';
import { type PackGroup, loadPacks } from './map-packs';

/** A group that has nothing to wait for has no entry. */
export type PackDownload =
  { status: 'loading'; loadedBytes: number; totalBytes: number } | { status: 'failed' };

/** `attempts` goes up when the user asks to try again. */
export const usePackStore = create<{
  downloads: Partial<Record<PackGroup, PackDownload>>;
  attempts: Partial<Record<PackGroup, number>>;
}>(() => ({ downloads: {}, attempts: {} }));

const setDownload = (group: PackGroup, download: PackDownload | undefined) =>
  usePackStore.setState(({ downloads }) => ({ downloads: { ...downloads, [group]: download } }));

export const dismissPackFailure = (group: PackGroup) => setDownload(group, undefined);
export const retryPacks = (group: PackGroup) =>
  usePackStore.setState(({ attempts }) => ({
    attempts: { ...attempts, [group]: (attempts[group] ?? 0) + 1 },
  }));

/** Loads a group and shows how far it is. Returns a function that stops the download. */
export function startPacks(group: PackGroup, onLoad: (pack: Blob) => Promise<void>): () => void {
  const controller = new AbortController();
  const { signal } = controller;
  void loadPacks(group, {
    signal,
    onLoad: async (pack) => {
      if (!signal.aborted) await onLoad(pack);
    },
    onProgress: (loadedBytes, totalBytes) => {
      if (!signal.aborted) setDownload(group, { status: 'loading', loadedBytes, totalBytes });
    },
  }).then((isComplete) => {
    if (!signal.aborted) setDownload(group, isComplete ? undefined : { status: 'failed' });
  });
  return () => {
    controller.abort();
    setDownload(group, undefined);
  };
}

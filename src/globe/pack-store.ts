import { create } from 'zustand';
import { type PackGroup, findSavedGroups, loadPacks } from './map-packs';

/** A group that has nothing to wait for has no entry. */
export type PackDownload =
  { status: 'loading'; loadedBytes: number; totalBytes: number } | { status: 'failed' };

/** `attempts` goes up when the user asks to try again. */
export const usePackStore = create<{
  downloads: Partial<Record<PackGroup, PackDownload>>;
  attempts: Partial<Record<PackGroup, number>>;
  /** Groups that are complete on this device. */
  saved: PackGroup[];
}>(() => ({ downloads: {}, attempts: {}, saved: [] }));

/** `unreachable` is a group that is not on this device while there is no network. */
export type PackState = 'loading' | 'failed' | 'saved' | 'unreachable' | 'missing';

export function packStateOf({
  download,
  isSaved,
  isOnline,
}: {
  download: PackDownload | undefined;
  isSaved: boolean;
  isOnline: boolean;
}): PackState {
  if (download) return download.status;
  if (isSaved) return 'saved';
  return isOnline ? 'missing' : 'unreachable';
}

/** The browser can delete saved packs at any time, so look again before showing them. */
export async function refreshSavedPacks() {
  usePackStore.setState({ saved: await findSavedGroups().catch(() => []) });
}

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
  }).then(async (isComplete) => {
    await refreshSavedPacks();
    if (!signal.aborted) setDownload(group, isComplete ? undefined : { status: 'failed' });
  });
  return () => {
    controller.abort();
    setDownload(group, undefined);
  };
}

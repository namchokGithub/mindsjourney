import type { Timeline } from '@/domain/types';
import { database } from '@/storage/database';
import { loadTimeline } from '@/storage/repository';
import { type PointTrack, buildTrack } from '@/timeline/build-legs';
import { resolveTimeline } from '@/timeline/resolve-timeline';
import { DEFAULT_RANGE_DAYS, buildView, findExtent, lastDays } from './build-view';
import type { ViewRequest, ViewResponse } from './types';

let cache: { timeline: Timeline; track: PointTrack } | null = null;

async function readTimeline() {
  const { datasets, timeline } = await loadTimeline(database);
  const resolved = resolveTimeline(datasets, timeline);
  return { timeline: resolved, track: buildTrack(resolved.pathBlocks) };
}

async function respond({ id, reload, range, hiddenModes }: ViewRequest) {
  if (reload || !cache) cache = await readTimeline();
  const extent = findExtent(cache.timeline);
  const view =
    extent &&
    buildView(
      cache.timeline,
      cache.track,
      range ?? lastDays(extent, DEFAULT_RANGE_DAYS),
      hiddenModes,
    );
  const response: ViewResponse = { id, extent, view };
  const transfer = view
    ? [view.recorded, view.estimated, view.explored].flatMap((set) =>
        Object.values(set).flatMap((value) => (ArrayBuffer.isView(value) ? [value.buffer] : [])),
      )
    : [];
  self.postMessage(response, { transfer });
}

// Requests run one after another, because a reload must finish before the next one reads the cache.
let queue = Promise.resolve();
self.onmessage = (event: MessageEvent<ViewRequest>) => {
  queue = queue
    .then(() => respond(event.data))
    .catch((error: unknown) => {
      // Rethrow outside the promise so that the client sees a worker error.
      setTimeout(() => {
        throw error;
      });
    });
};

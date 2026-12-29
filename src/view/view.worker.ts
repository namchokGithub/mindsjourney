import { DEFAULT_RANGE_DAYS, clipRanges, lastDays } from '@/domain/day-ranges';
import { type PrivatePlace, findHiddenCircles } from '@/domain/hidden-ground';
import type { DayRange, Timeline } from '@/domain/types';
import { type RegionMap, decodeRegionPack } from '@/places/region-lookup';
import { database } from '@/storage/database';
import { loadSegments, loadTimeline } from '@/storage/repository';
import { computeStatistics } from '@/statistics/compute-statistics';
import { computeDays } from '@/statistics/journey-days';
import { type PointTrack, buildTrack } from '@/timeline/build-legs';
import { findOverlaps } from '@/timeline/find-conflicts';
import { resolveTimeline } from '@/timeline/resolve-timeline';
import { buildView, findExtent, findPrivatePlaces } from './build-view';
import { findRecords } from './find-records';
import { measureNewGround } from './measure-new-ground';
import { measureProgress } from './measure-progress';
import type {
  DaysRequest,
  DaysResponse,
  NewGroundRequest,
  NewGroundResponse,
  OverlapsRequest,
  OverlapsResponse,
  ProgressRequest,
  ProgressResponse,
  RecordsRequest,
  RecordsResponse,
  TotalsRequest,
  TotalsResponse,
  ViewRequest,
  ViewResponse,
} from './types';

let cache: {
  timeline: Timeline;
  track: PointTrack;
  privatePlaces: PrivatePlace[];
} | null = null;

async function readTimeline() {
  const { datasets, timeline } = await loadTimeline(database);
  const resolved = resolveTimeline(datasets, timeline);
  return {
    timeline: resolved,
    track: buildTrack(resolved.pathBlocks),
    // One file can lack the home that another one marks. It must stay hidden all the same.
    privatePlaces: findPrivatePlaces(timeline.visits),
  };
}

/** Saved dates, or those of another file, can lie outside the data. */
function fitRange(range: DayRange | null, extent: DayRange): DayRange {
  return (range && clipRanges([range], extent)[0]) ?? lastDays(extent, DEFAULT_RANGE_DAYS);
}

async function respondWithView({ id, reload, range, hiddenModes, hiding }: ViewRequest) {
  if (reload || !cache) cache = await readTimeline();
  const extent = findExtent(cache.timeline);
  const view =
    extent &&
    buildView(cache.timeline, cache.track, fitRange(range, extent), hiddenModes, {
      isOn: hiding.isOn,
      circles: findHiddenCircles(cache.privatePlaces, hiding.salt, hiding.radiusKm),
    });
  const response: ViewResponse = { kind: 'view', id, extent, view };
  const transfer = view
    ? [view.recorded, view.estimated, view.explored].flatMap((set) =>
        Object.values(set).flatMap((value) => (ArrayBuffer.isView(value) ? [value.buffer] : [])),
      )
    : [];
  self.postMessage(response, { transfer });
}

async function respondWithTotals({ id, ranges }: TotalsRequest) {
  cache ??= await readTimeline();
  const { timeline } = cache;
  const totals = ranges.map((range) => computeStatistics(timeline, range));
  self.postMessage({ kind: 'totals', id, ranges, totals } satisfies TotalsResponse);
}

/** The last request that makes the answers to earlier questions about new ground useless. */
let newest: Request | null = null;

async function respondWithNewGround(request: NewGroundRequest) {
  if (newest !== request) return;
  cache ??= await readTimeline();
  const km2 = measureNewGround(cache.timeline, cache.track, request.range, request.hiddenModes);
  self.postMessage({ kind: 'newGround', id: request.id, km2 } satisfies NewGroundResponse);
}

async function respondWithDays({ id }: DaysRequest) {
  cache ??= await readTimeline();
  self.postMessage({ kind: 'days', id, days: computeDays(cache.timeline) } satisfies DaysResponse);
}

async function respondWithRecords({ id, hiding }: RecordsRequest) {
  cache ??= await readTimeline();
  const circles = findHiddenCircles(cache.privatePlaces, hiding.salt, hiding.radiusKm);
  const records = findRecords(cache.timeline, hiding.isOn ? circles : []);
  self.postMessage({ kind: 'records', id, records } satisfies RecordsResponse);
}

async function respondWithOverlaps({ id }: OverlapsRequest) {
  const { datasets, ...segments } = await loadSegments(database);
  const overlaps = findOverlaps(datasets, segments);
  self.postMessage({ kind: 'overlaps', id, overlaps } satisfies OverlapsResponse);
}

let regionMap: RegionMap | null = null;

async function respondWithProgress({ id, regions }: ProgressRequest) {
  cache ??= await readTimeline();
  regionMap ??= decodeRegionPack(await regions.arrayBuffer());
  const progress = measureProgress(cache.timeline.visits, regionMap);
  self.postMessage({ kind: 'progress', id, progress } satisfies ProgressResponse);
}

type Request =
  | ViewRequest
  | TotalsRequest
  | NewGroundRequest
  | DaysRequest
  | RecordsRequest
  | OverlapsRequest
  | ProgressRequest;

function respond(request: Request) {
  if (request.kind === 'view') return respondWithView(request);
  if (request.kind === 'totals') return respondWithTotals(request);
  if (request.kind === 'days') return respondWithDays(request);
  if (request.kind === 'records') return respondWithRecords(request);
  if (request.kind === 'overlaps') return respondWithOverlaps(request);
  if (request.kind === 'progress') return respondWithProgress(request);
  return respondWithNewGround(request);
}

// Requests run one after another, because a reload must finish before the next one reads the cache.
let queue = Promise.resolve();
self.onmessage = ({ data }: MessageEvent<Request>) => {
  if (data.kind === 'view' || data.kind === 'newGround') newest = data;
  queue = queue
    .then(() => respond(data))
    .catch((error: unknown) => {
      // Rethrow outside the promise so that the client sees a worker error.
      setTimeout(() => {
        throw error;
      });
    });
};

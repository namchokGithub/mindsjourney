import { MAX_DATASETS } from '@/domain/limits';
import { TimelineParseError, parseTimeline } from '@/parser/parse-timeline';
import { fetchCities, fetchCountries } from '@/places/map-files';
import { type PlaceContext, createPlaceLookup } from '@/places/place-lookup';
import { database } from '@/storage/database';
import { type SaveOptions, datasetIdOf, loadSegments, saveImport } from '@/storage/repository';
import { findConflicts } from '@/timeline/find-conflicts';
import { summarizeImport } from '@/timeline/summarize-import';
import type { ImportMessage, ImportRequest } from './messages';

const PROGRESS_INTERVAL_MS = 80;
const send = (message: ImportMessage) => self.postMessage(message);

let handleChoice: ((options: SaveOptions) => void) | null = null;

async function* readChunks(file: File) {
  const reader = file.stream().getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    yield value;
  }
}

async function runImport(file: File) {
  if ((await database.datasets.count()) >= MAX_DATASETS)
    return send({ type: 'failed', reason: 'full' });
  let lastProgress = 0;
  const parsed = await parseTimeline(readChunks(file), (bytesRead) => {
    const now = performance.now();
    if (now - lastProgress < PROGRESS_INTERVAL_MS) return;
    lastProgress = now;
    send({ type: 'progress', bytesRead });
  });
  send({ type: 'saving' });

  const lookup = createPlaceLookup(...(await Promise.all([fetchCountries(), fetchCities()])));
  const contexts = new Map<string, PlaceContext>();
  const visits = parsed.visits.map((visit) => {
    const context = contexts.get(visit.placeKey) ?? lookup(visit.at);
    contexts.set(visit.placeKey, context);
    return { ...visit, ...context };
  });
  const input = { ...parsed, visits, fileName: file.name, importedAt: Date.now() };
  const { datasets, ...stored } = await loadSegments(database);
  const id = await datasetIdOf(input);
  // A file that is already in changes nothing, so there is nothing to ask.
  const isKnown = datasets.some((dataset) => dataset.id === id);
  const conflicts = isKnown ? [] : findConflicts(input, datasets, stored);
  let options: SaveOptions | undefined;
  if (conflicts.length > 0) {
    send({ type: 'conflict', conflicts, storedCount: datasets.length });
    options = await new Promise<SaveOptions>((resolve) => (handleChoice = resolve));
    send({ type: 'saving' });
  }
  const summary = summarizeImport(input, datasets, stored, options?.remove);
  const { dataset, alreadyImported } = await saveImport(database, input, options);
  send({ type: 'done', result: { dataset, alreadyImported, summary } });
}

self.onmessage = ({ data }: MessageEvent<ImportRequest>) => {
  if (data.type === 'choose') return handleChoice?.(data.options);
  runImport(data.file).catch((error: unknown) => {
    // The error text can quote the file, so only its kind leaves the worker.
    send({ type: 'failed', reason: error instanceof TimelineParseError ? error.code : 'storage' });
  });
};

import { TimelineParseError, parseTimeline } from '@/parser/parse-timeline';
import { fetchCities, fetchCountries } from '@/places/map-files';
import { type PlaceContext, createPlaceLookup } from '@/places/place-lookup';
import { database } from '@/storage/database';
import { saveImport } from '@/storage/repository';
import type { ImportMessage } from './messages';

const PROGRESS_INTERVAL_MS = 80;
const send = (message: ImportMessage) => self.postMessage(message);

async function* readChunks(file: File) {
  const reader = file.stream().getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    yield value;
  }
}

async function runImport(file: File) {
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
  const result = await saveImport(database, {
    ...parsed,
    visits,
    fileName: file.name,
    importedAt: Date.now(),
  });
  send({ type: 'done', result });
}

self.onmessage = (event: MessageEvent<File>) => {
  runImport(event.data).catch((error: unknown) => {
    // The error text can quote the file, so only its kind leaves the worker.
    send({ type: 'failed', reason: error instanceof TimelineParseError ? error.code : 'storage' });
  });
};

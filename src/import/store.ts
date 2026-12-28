import { create } from 'zustand';
import type { SaveOptions } from '@/storage/repository';
import type { Conflict } from '@/timeline/find-conflicts';
import type { ImportFailure, ImportMessage, ImportRequest, ImportResult } from './messages';

/** The place of a file among those that the user chose together. */
export type Place = { position: number; count: number };
export type FailedFile = { fileName: string; reason: ImportFailure };

export type ImportState =
  | { status: 'idle' }
  | ({ status: 'reading'; fileName: string; bytesRead: number; totalBytes: number } & Place)
  | ({ status: 'saving'; fileName: string } & Place)
  /** The file says something else than stored ones about the same time. */
  | ({
      status: 'choosing';
      fileName: string;
      conflicts: Conflict[];
      storedCount: number;
    } & Place)
  /** All files are through, and one of the lists has an entry at least. */
  | { status: 'done'; results: ImportResult[]; failures: FailedFile[] };

export const useImportStore = create<{ state: ImportState }>(() => ({ state: { status: 'idle' } }));

const setState = (state: ImportState) => useImportStore.setState({ state });

type Batch = {
  files: File[];
  position: number;
  results: ImportResult[];
  failures: FailedFile[];
  onSaved: () => void;
};
let batch: Batch | null = null;
let worker: Worker | null = null;

const post = (message: ImportRequest) => worker?.postMessage(message);

function stopWorker() {
  worker?.terminate();
  worker = null;
}

/** Ends the batch. The view loads once, after the last file. */
function finish() {
  stopWorker();
  if (!batch) return;
  const { results, failures, onSaved } = batch;
  batch = null;
  setState(
    results.length + failures.length > 0
      ? { status: 'done', results, failures }
      : { status: 'idle' },
  );
  if (results.some(({ alreadyImported }) => !alreadyImported)) onSaved();
}

function importNext() {
  stopWorker();
  const file = batch?.files[batch.position];
  if (!batch || !file) return finish();
  const { results, failures } = batch;
  const place = { position: ++batch.position, count: batch.files.length };
  const fileName = file.name;
  const fail = (reason: ImportFailure) => {
    failures.push({ fileName, reason });
    importNext();
  };
  setState({ status: 'reading', fileName, bytesRead: 0, totalBytes: file.size, ...place });
  worker = new Worker(new URL('./import.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }: MessageEvent<ImportMessage>) => {
    if (data.type === 'progress') {
      const { bytesRead } = data;
      setState({ status: 'reading', fileName, bytesRead, totalBytes: file.size, ...place });
    } else if (data.type === 'saving') {
      setState({ status: 'saving', fileName, ...place });
    } else if (data.type === 'conflict') {
      const { conflicts, storedCount } = data;
      setState({ status: 'choosing', fileName, conflicts, storedCount, ...place });
    } else if (data.type === 'done') {
      results.push(data.result);
      importNext();
    } else fail(data.reason);
  };
  worker.onerror = () => fail('storage');
  post({ type: 'start', file });
}

/** Imports one file after another, because each one can ask about those before it. */
export function startImport(files: File[], onSaved: () => void) {
  if (files.length === 0) return;
  if (batch) {
    batch.files = [...batch.files, ...files];
    return;
  }
  batch = { files, position: 0, results: [], failures: [], onSaved };
  importNext();
}

/** Answers the question about a conflict. */
export const chooseImport = (options: SaveOptions) => post({ type: 'choose', options });

/** Leaves the current file out and goes on with the next one. */
export const skipImport = importNext;

export const failImport = (fileName: string, reason: ImportFailure) =>
  setState({ status: 'done', results: [], failures: [{ fileName, reason }] });

/**
 * Closes the message, or stops at the current file. Terminating the worker aborts an open
 * transaction, so no file is half saved. Files that are already in stay.
 */
export function dismissImport() {
  finish();
  setState({ status: 'idle' });
}

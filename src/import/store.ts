import { create } from 'zustand';
import type { SaveResult } from '@/storage/repository';
import type { ImportFailure, ImportMessage } from './messages';

export type ImportState =
  | { status: 'idle' }
  | { status: 'reading'; fileName: string; bytesRead: number; totalBytes: number }
  | { status: 'saving'; fileName: string }
  | { status: 'done'; result: SaveResult }
  | { status: 'failed'; fileName: string; reason: ImportFailure };

export const useImportStore = create<{ state: ImportState }>(() => ({ state: { status: 'idle' } }));

const setState = (state: ImportState) => useImportStore.setState({ state });
let worker: Worker | null = null;

function stopWorker() {
  worker?.terminate();
  worker = null;
}

export function startImport(file: File, onSaved: () => void) {
  stopWorker();
  const fileName = file.name;
  setState({ status: 'reading', fileName, bytesRead: 0, totalBytes: file.size });
  worker = new Worker(new URL('./import.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }: MessageEvent<ImportMessage>) => {
    if (data.type === 'progress') {
      setState({ status: 'reading', fileName, bytesRead: data.bytesRead, totalBytes: file.size });
    } else if (data.type === 'saving') {
      setState({ status: 'saving', fileName });
    } else if (data.type === 'done') {
      stopWorker();
      setState({ status: 'done', result: data.result });
      if (!data.result.alreadyImported) onSaved();
    } else {
      stopWorker();
      setState({ status: 'failed', fileName, reason: data.reason });
    }
  };
  worker.onerror = () => {
    stopWorker();
    setState({ status: 'failed', fileName, reason: 'storage' });
  };
  worker.postMessage(file);
}

export const failImport = (fileName: string, reason: ImportFailure) =>
  setState({ status: 'failed', fileName, reason });

/** Terminating the worker aborts an open transaction, so nothing is half saved. */
export function dismissImport() {
  stopWorker();
  setState({ status: 'idle' });
}

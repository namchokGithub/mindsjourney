import type { ImportErrorCode } from '@/parser/parse-timeline';
import type { SaveOptions, SaveResult } from '@/storage/repository';
import type { Conflict } from '@/timeline/find-conflicts';
import type { ImportSummary } from '@/timeline/summarize-import';

export type ImportFailure = ImportErrorCode | 'full' | 'storage' | 'download';

export type ImportResult = Pick<SaveResult, 'dataset' | 'alreadyImported'> & {
  summary: ImportSummary;
};

export type ImportMessage =
  | { type: 'progress'; bytesRead: number }
  | { type: 'saving' }
  /** Nothing is saved yet. The worker waits for the choice of the user. */
  | { type: 'conflict'; conflicts: Conflict[]; storedCount: number }
  | { type: 'done'; result: ImportResult }
  | { type: 'failed'; reason: ImportFailure };

export type ImportRequest =
  { type: 'start'; file: File } | { type: 'choose'; options: SaveOptions };

import type { ImportErrorCode } from '@/parser/parse-timeline';
import type { SaveOptions, SaveResult } from '@/storage/repository';
import type { Conflict } from '@/timeline/find-conflicts';

export type ImportFailure = ImportErrorCode | 'storage' | 'download';

export type ImportMessage =
  | { type: 'progress'; bytesRead: number }
  | { type: 'saving' }
  /** Nothing is saved yet. The worker waits for the choice of the user. */
  | { type: 'conflict'; conflicts: Conflict[]; storedCount: number }
  | { type: 'done'; result: SaveResult }
  | { type: 'failed'; reason: ImportFailure };

export type ImportRequest =
  { type: 'start'; file: File } | { type: 'choose'; options: SaveOptions };

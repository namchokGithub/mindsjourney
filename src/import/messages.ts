import type { ImportErrorCode } from '@/parser/parse-timeline';
import type { SaveResult } from '@/storage/repository';

export type ImportFailure = ImportErrorCode | 'storage' | 'download';

export type ImportMessage =
  | { type: 'progress'; bytesRead: number }
  | { type: 'saving' }
  | { type: 'done'; result: SaveResult }
  | { type: 'failed'; reason: ImportFailure };

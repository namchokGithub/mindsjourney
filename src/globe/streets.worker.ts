import { type Square, unzip } from './cell-pack';
import { type StreetLines, decodeStreets } from './street-cells';

export type StreetRequest = { key: string; square: Square; data: Blob };
export type StreetResponse = { key: string; square: Square; lines: StreetLines };

self.onmessage = async ({ data: { key, square, data } }: MessageEvent<StreetRequest>) => {
  const lines = decodeStreets(await unzip(data), square);
  self.postMessage({ key, square, lines } satisfies StreetResponse, {
    transfer: [lines.positions.buffer, lines.levels.buffer],
  });
};

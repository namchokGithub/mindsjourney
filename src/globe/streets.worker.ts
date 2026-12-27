import { type Square, type StreetLines, decodeStreets, unzip } from './street-cells';

export type StreetRequest = { key: string; square: Square; data: Blob };
export type StreetResponse = { key: string; lines: StreetLines };

self.onmessage = async ({ data: { key, square, data } }: MessageEvent<StreetRequest>) => {
  const lines = decodeStreets(await unzip(data), square);
  self.postMessage({ key, lines } satisfies StreetResponse, {
    transfer: [lines.positions.buffer, lines.levels.buffer],
  });
};

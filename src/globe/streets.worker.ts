import { type StreetCell, type StreetLines, decodeStreets } from './street-cells';

export type StreetRequest = { id: number; cell: StreetCell };
export type StreetResponse = { id: number; lines: StreetLines };

self.onmessage = async ({ data: { id, cell } }: MessageEvent<StreetRequest>) => {
  const unzipped = cell.data.stream().pipeThrough(new DecompressionStream('gzip'));
  const bytes = new Uint8Array(await new Response(unzipped).arrayBuffer());
  const lines = decodeStreets(bytes, cell);
  self.postMessage({ id, lines } satisfies StreetResponse, {
    transfer: [lines.positions.buffer, lines.levels.buffer],
  });
};

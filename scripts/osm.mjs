// Reads the OpenStreetMap extract of Thailand by Geofabrik and writes packs of map cells.
import { readOsmPbf } from '@osmix/pbf';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, rename, stat, writeFile } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const SOURCE = 'https://download.geofabrik.de/asia/thailand-latest.osm.pbf';
const cacheDir = fileURLToPath(new URL('../node_modules/.cache/osm/', import.meta.url));
/** Integer coordinates in steps of 1.1 m. */
export const SCALE = 1e5;

export async function download() {
  await mkdir(cacheDir, { recursive: true });
  const path = `${cacheDir}thailand-latest.osm.pbf`;
  if (await stat(path).catch(() => null)) return path;
  const response = await fetch(SOURCE);
  if (!response.ok) throw new Error(`${SOURCE}: HTTP ${response.status}`);
  await pipeline(Readable.fromWeb(response.body), createWriteStream(`${path}.part`));
  await rename(`${path}.part`, path);
  return path;
}

export async function* blocksOf(path) {
  const { blocks } = await readOsmPbf(createReadStream(path, { highWaterMark: 1 << 20 }));
  yield* blocks;
}

/** Reads the numbered strings of a block. */
export function stringsOf(table) {
  const text = new TextDecoder();
  const strings = new Map();
  return (i) => {
    if (!strings.has(i)) strings.set(i, text.decode(table[i]));
    return strings.get(i);
  };
}

export const tagsOf = ({ keys, vals }, read) =>
  Object.fromEntries(keys.map((key, i) => [read(key), read(vals[i])]));

/** Coordinates of the nodes in `lists` of node ids. A Map cannot hold all of them, so ids are sorted. */
export async function readNodes(path, lists) {
  const all = new Float64Array(lists.reduce((sum, { length }) => sum + length, 0));
  let count = 0;
  for (const list of lists) for (const id of list) all[count++] = id;
  const ids = all.sort().filter((id, i, sorted) => i === 0 || sorted[i - 1] !== id);
  const xs = new Int32Array(ids.length);
  const ys = new Int32Array(ids.length);
  const indexOf = (id) => {
    let [low, high] = [0, ids.length - 1];
    while (low <= high) {
      const middle = (low + high) >> 1;
      if (ids[middle] === id) return middle;
      if (ids[middle] < id) low = middle + 1;
      else high = middle - 1;
    }
    return -1;
  };
  for await (const block of blocksOf(path)) {
    const { granularity = 100, lat_offset = 0, lon_offset = 0, primitivegroup } = block;
    for (const { dense } of primitivegroup) {
      if (!dense) continue;
      let [id, lat, lon] = [0, 0, 0];
      for (let i = 0; i < dense.id.length; i++) {
        id += dense.id[i];
        lat += dense.lat[i];
        lon += dense.lon[i];
        const at = indexOf(id);
        if (at < 0) continue;
        xs[at] = Math.round((lon_offset + granularity * lon) * 1e-9 * SCALE);
        ys[at] = Math.round((lat_offset + granularity * lat) * 1e-9 * SCALE);
      }
    }
  }
  return {
    count: ids.length,
    missing: xs.filter((x) => x === 0).length,
    at: (id) => {
      const i = indexOf(id);
      return [xs[i], ys[i]];
    },
  };
}

/**
 * Writes the length of the index, the zipped index, and the zipped cells. `cells` maps
 * "column row" to a list, and `encode` turns a list and the corner of its cell into zipped bytes.
 * The index lists the column, the row, and the length in bytes of every cell. Column and row are
 * counted from 0 degrees. The reader is in src/globe/cell-pack.ts.
 */
export async function writeCells(file, size, cells, encode) {
  const index = [];
  const parts = [];
  for (const [key, items] of cells) {
    const [column, row] = key.split(' ').map(Number);
    const data = encode(items, [column * size, row * size]);
    index.push(column, row, data.length);
    parts.push(data);
  }
  const json = gzipSync(Buffer.from(JSON.stringify({ size, cells: index })), { level: 9 });
  const length = Buffer.alloc(4);
  length.writeUInt32LE(json.length);
  const pack = Buffer.concat([length, json, ...parts]);
  await writeFile(fileURLToPath(new URL(`../public/map/${file}`, import.meta.url)), pack);
  console.log(`${file}: ${pack.length} bytes, index ${json.length}, ${cells.size} cells`);
}

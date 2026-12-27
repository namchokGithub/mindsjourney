// Builds the street packs in public/map/ from the OpenStreetMap extract of Thailand by Geofabrik.
// Needs Node 24.
import { readOsmPbf } from '@osmix/pbf';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, rename, stat, writeFile } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const SOURCE = 'https://download.geofabrik.de/asia/thailand-latest.osm.pbf';
const cacheDir = fileURLToPath(new URL('../node_modules/.cache/osm/', import.meta.url));
/** Index in this list is the class in the file. `link` roads are the ramps of a class. */
const CLASSES = [
  ['motorway', 'motorway_link', 'trunk', 'trunk_link'],
  ['primary', 'primary_link'],
  ['secondary', 'secondary_link'],
  ['tertiary', 'tertiary_link'],
  ['residential', 'unclassified', 'living_street'],
  ['service'],
];
const CLASS_OF = new Map(CLASSES.flatMap((names, i) => names.map((name) => [name, i])));
const SERVICE = 5;
/** Large roads show from far away, so they come in large cells and in a pack of their own. */
const PACKS = [
  { file: 'streets-thailand-main-1.pack', classes: [0, 1, 2, 3], cellDegrees: 0.16 },
  { file: 'streets-thailand-local-1.pack', classes: [4, 5], cellDegrees: 0.04 },
];
/** Integer coordinates in steps of 1.1 m. */
const SCALE = 1e5;
const TOLERANCE = 1.3;

async function download() {
  await mkdir(cacheDir, { recursive: true });
  const path = `${cacheDir}thailand-latest.osm.pbf`;
  if (await stat(path).catch(() => null)) return path;
  const response = await fetch(SOURCE);
  if (!response.ok) throw new Error(`${SOURCE}: HTTP ${response.status}`);
  await pipeline(Readable.fromWeb(response.body), createWriteStream(`${path}.part`));
  await rename(`${path}.part`, path);
  return path;
}

async function* blocksOf(path) {
  const { blocks } = await readOsmPbf(createReadStream(path, { highWaterMark: 1 << 20 }));
  yield* blocks;
}

/** Ways with a drawn class, as lists of node ids. */
async function readWays(path) {
  const ways = [];
  const text = new TextDecoder();
  for await (const { stringtable, primitivegroup } of blocksOf(path)) {
    const strings = new Map();
    const read = (i) => {
      if (!strings.has(i)) strings.set(i, text.decode(stringtable[i]));
      return strings.get(i);
    };
    for (const { keys, vals, refs } of primitivegroup.flatMap((group) => group.ways)) {
      const tags = {};
      keys.forEach((key, i) => (tags[read(key)] = read(vals[i])));
      const level = CLASS_OF.get(tags.highway);
      if (level === undefined || tags.area === 'yes') continue;
      const name = (tags['name:en'] || tags.name || tags.ref || '').trim();
      // Driveways and parking aisles. Many named sois have the class `service` too.
      if (level === SERVICE && tags.service && tags.service !== 'alley' && !name) continue;
      if (level === SERVICE && ['private', 'no'].includes(tags.access)) continue;
      let id = 0;
      ways.push({ level, name, nodes: refs.map((delta) => (id += delta)) });
    }
  }
  return ways;
}

/** Coordinates of the nodes that the ways use. A Map cannot hold all of them, so ids are sorted. */
async function readNodes(path, ways) {
  const all = new Float64Array(ways.reduce((sum, { nodes }) => sum + nodes.length, 0));
  let count = 0;
  for (const { nodes } of ways) for (const id of nodes) all[count++] = id;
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

/** Joins ways of the same street end to end. OpenStreetMap splits them at every change of a tag. */
function join(streets) {
  const groups = Map.groupBy(streets, ({ level, name }) => `${level} ${name}`);
  return [...groups.values()].flatMap((group) => {
    const atEnd = new Map();
    const add = (street) => {
      for (const node of new Set([street.nodes[0], street.nodes.at(-1)]))
        atEnd.set(node, (atEnd.get(node) ?? new Set()).add(street));
    };
    const remove = (street) => {
      for (const node of [street.nodes[0], street.nodes.at(-1)]) atEnd.get(node)?.delete(street);
    };
    group.forEach(add);
    const joined = [];
    for (const street of group) {
      if (street.isUsed) continue;
      remove(street);
      street.isUsed = true;
      let nodes = street.nodes;
      for (let side = 0; side < 2; side++) {
        for (;;) {
          const end = nodes.at(-1);
          const next = [...(atEnd.get(end) ?? [])][0];
          if (!next) break;
          remove(next);
          next.isUsed = true;
          const more = next.nodes[0] === end ? next.nodes : next.nodes.toReversed();
          nodes = [...nodes, ...more.slice(1)];
        }
        nodes = nodes.toReversed();
      }
      joined.push({ level: street.level, name: street.name, nodes });
    }
    return joined;
  });
}

/** Douglas-Peucker. Leaves out points that move the line by less than the tolerance. */
function simplify(points) {
  const keep = new Set([0, points.length - 1]);
  const stack = [[0, points.length - 1]];
  while (stack.length > 0) {
    const [from, to] = stack.pop();
    const [a, b] = [points[from], points[to]];
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const length2 = dx * dx + dy * dy;
    let [worst, at] = [TOLERANCE, -1];
    for (let i = from + 1; i < to; i++) {
      const [x, y] = [points[i][0] - a[0], points[i][1] - a[1]];
      const t = length2 ? Math.min(1, Math.max(0, (x * dx + y * dy) / length2)) : 0;
      const away = Math.hypot(x - dx * t, y - dy * t);
      if (away > worst) [worst, at] = [away, i];
    }
    if (at < 0) continue;
    keep.add(at);
    stack.push([from, at], [at, to]);
  }
  return points.filter((_, i) => keep.has(i));
}

/** Cuts a line into the pieces of each cell. A segment belongs to the cell of its middle. */
function cutIntoCells(cells, size, street) {
  let key = null;
  let piece = [];
  const finish = () => {
    if (piece.length < 2) return;
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push({ level: street.level, name: street.name, points: piece });
  };
  for (let i = 1; i < street.points.length; i++) {
    const [a, b] = [street.points[i - 1], street.points[i]];
    const next = [0, 1].map((k) => Math.floor((a[k] + b[k]) / 2 / size)).join(' ');
    if (next !== key) {
      finish();
      [key, piece] = [next, [a]];
    }
    piece.push(b);
  }
  finish();
}

/** The reader is in src/globe/street-cells.ts. */
function encode(pieces, [originX, originY]) {
  const bytes = [];
  const number = (value) => {
    let rest = value;
    while (rest > 127) {
      bytes.push((rest & 127) | 128);
      rest = Math.floor(rest / 128);
    }
    bytes.push(rest);
  };
  const signed = (value) => number(value < 0 ? -value * 2 - 1 : value * 2);
  const names = [...new Set(pieces.map(({ name }) => name).filter(Boolean))];
  const json = Buffer.from(JSON.stringify(names));
  number(json.length);
  for (const byte of json) bytes.push(byte);
  // Small roads first, so that large ones cover them where they cross.
  for (const { level, name, points } of pieces.toSorted((a, b) => b.level - a.level)) {
    number(level);
    number(names.indexOf(name) + 1);
    number(points.length);
    let [x, y] = [originX, originY];
    for (const point of points) {
      signed(point[0] - x);
      signed(point[1] - y);
      [x, y] = point;
    }
  }
  return gzipSync(Buffer.from(bytes), { level: 9 });
}

/**
 * The length of the index, the zipped index, and the zipped cells. The index lists the column, the
 * row, and the length in bytes of every cell. Column and row are counted from 0 degrees.
 */
async function writePack({ file, classes, cellDegrees }, streets) {
  const cells = new Map();
  for (const street of streets)
    if (classes.includes(street.level)) cutIntoCells(cells, cellDegrees * SCALE, street);
  const size = Math.round(cellDegrees * SCALE);
  const index = [];
  const parts = [];
  let largest = 0;
  for (const [key, pieces] of cells) {
    const [column, row] = key.split(' ').map(Number);
    const data = encode(pieces, [column * size, row * size]);
    index.push(column, row, data.length);
    parts.push(data);
    largest = Math.max(
      largest,
      pieces.reduce((n, { points }) => n + points.length - 1, 0),
    );
  }
  const json = gzipSync(Buffer.from(JSON.stringify({ size, cells: index })), { level: 9 });
  const length = Buffer.alloc(4);
  length.writeUInt32LE(json.length);
  const pack = Buffer.concat([length, json, ...parts]);
  await writeFile(fileURLToPath(new URL(`../public/map/${file}`, import.meta.url)), pack);
  const segments = [...cells.values()].flat().reduce((n, { points }) => n + points.length - 1, 0);
  console.log(`${file}: ${pack.length} bytes, index ${json.length}, ${cells.size} cells`);
  console.log(`  ${segments} segments, at most ${largest} in a cell`);
}

const path = await download();
const ways = await readWays(path);
const nodes = await readNodes(path, ways);
console.log(`${ways.length} ways, ${nodes.count} nodes, ${nodes.missing} missing`);
const streets = join(ways).map(({ level, name, nodes: ids }) => ({
  level,
  name,
  points: simplify(ids.map(nodes.at)),
}));
console.log(
  `${streets.length} streets after joining, ${streets.filter(({ name }) => name).length} named`,
);
for (const pack of PACKS) await writePack(pack, streets);

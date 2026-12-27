// Builds the street pack in public/map/ from the OpenStreetMap extract of Thailand by Geofabrik.
// The areas are chosen by population. Needs about 3 GB of memory and Node 24.
import { readOsmPbf } from '@osmix/pbf';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, rename, stat, writeFile } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const SOURCE = 'https://download.geofabrik.de/asia/thailand-latest.osm.pbf';
const cacheDir = fileURLToPath(new URL('../node_modules/.cache/osm/', import.meta.url));
const AREAS = [
  {
    file: 'streets-bangkok-1.pack',
    bounds: { south: 13.49, west: 100.32, north: 13.96, east: 100.95 },
  },
];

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
/** Large roads show from far away, so they come in large cells. */
const TIERS = [
  { name: 'main', classes: [0, 1, 2, 3], cellDegrees: 0.16 },
  { name: 'local', classes: [4, 5], cellDegrees: 0.02 },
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

/** Ways with a drawn class. Nodes come before ways in the file, so one pass is enough. */
async function readStreets(path, bounds) {
  const nodes = new Map();
  const streets = [];
  const text = new TextDecoder();
  const { header, blocks } = await readOsmPbf(createReadStream(path, { highWaterMark: 1 << 20 }));
  const { south, west, north, east } = bounds;
  for await (const block of blocks) {
    const { granularity = 100, lat_offset = 0, lon_offset = 0, stringtable } = block;
    const strings = new Map();
    const read = (i) => {
      if (!strings.has(i)) strings.set(i, text.decode(stringtable[i]));
      return strings.get(i);
    };
    for (const { dense, ways } of block.primitivegroup) {
      if (dense) {
        let [id, y, x] = [0, 0, 0];
        for (let i = 0; i < dense.id.length; i++) {
          id += dense.id[i];
          y += dense.lat[i];
          x += dense.lon[i];
          const lat = (lat_offset + granularity * y) * 1e-9;
          const lng = (lon_offset + granularity * x) * 1e-9;
          if (lat > south && lat < north && lng > west && lng < east)
            nodes.set(id, [Math.round(lng * SCALE), Math.round(lat * SCALE)]);
        }
      }
      for (const { keys, vals, refs } of ways) {
        const tags = {};
        keys.forEach((key, i) => (tags[read(key)] = read(vals[i])));
        const level = CLASS_OF.get(tags.highway);
        if (level === undefined || tags.area === 'yes') continue;
        const name = (tags['name:en'] || tags.name || tags.ref || '').trim();
        // Driveways and parking aisles. Many named sois have the class `service` too.
        if (level === SERVICE && tags.service && tags.service !== 'alley' && !name) continue;
        if (level === SERVICE && ['private', 'no'].includes(tags.access)) continue;
        let id = 0;
        let run = [];
        const finish = () => {
          if (run.length > 1) streets.push({ level, name, nodes: run });
          run = [];
        };
        for (const delta of refs) {
          id += delta;
          if (nodes.has(id)) run.push(id);
          else finish();
        }
        finish();
      }
    }
  }
  return { header, nodes, streets };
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
function cutIntoCells(cells, tier, street) {
  const size = tier.cellDegrees * SCALE;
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
  bytes.push(...json);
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

async function writePack(file, streets) {
  const index = [];
  const parts = [];
  let offset = 0;
  for (const tier of TIERS) {
    const cells = new Map();
    for (const street of streets)
      if (tier.classes.includes(street.level)) cutIntoCells(cells, tier, street);
    const size = tier.cellDegrees * SCALE;
    let bytes = 0;
    for (const [key, pieces] of cells) {
      const [x, y] = key.split(' ').map((value) => Math.round(Number(value) * size));
      const data = encode(pieces, [x, y]);
      index.push({ tier: tier.name, x, y, size, offset, length: data.length });
      parts.push(data);
      offset += data.length;
      bytes += data.length;
    }
    const segments = [...cells.values()].flat().reduce((n, { points }) => n + points.length - 1, 0);
    console.log(
      `  ${tier.name}: ${cells.size} cells, ${segments} segments, ${(bytes / 1e6).toFixed(2)} MB`,
    );
  }
  const json = Buffer.from(JSON.stringify(index));
  const length = Buffer.alloc(4);
  length.writeUInt32LE(json.length);
  const pack = Buffer.concat([length, json, ...parts]);
  await writeFile(fileURLToPath(new URL(`../public/map/${file}`, import.meta.url)), pack);
  console.log(`${file}: ${pack.length} bytes`);
}

const path = await download();
for (const { file, bounds } of AREAS) {
  const { header, nodes, streets } = await readStreets(path, bounds);
  const date = new Date((header.osmosis_replication_timestamp ?? 0) * 1000).toISOString();
  console.log(
    `OpenStreetMap data of ${date.slice(0, 10)}, ${nodes.size} nodes, ${streets.length} ways`,
  );
  const joined = join(streets).map(({ level, name, nodes: ids }) => ({
    level,
    name,
    points: simplify(ids.map((id) => nodes.get(id))),
  }));
  const named = joined.filter(({ name }) => name).length;
  console.log(`  ${joined.length} streets after joining, ${named} with a name`);
  await writePack(file, joined);
}

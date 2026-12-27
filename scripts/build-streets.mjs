// Builds the street packs in public/map/ from the OpenStreetMap extract of Thailand by Geofabrik.
// Needs Node 24.
import { gzipSync } from 'node:zlib';
import { SCALE, blocksOf, download, readNodes, stringsOf, tagsOf, writeCells } from './osm.mjs';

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
const TOLERANCE = 1.3;

/** Ways with a drawn class, as lists of node ids. */
async function readWays(path) {
  const ways = [];
  for await (const { stringtable, primitivegroup } of blocksOf(path)) {
    const read = stringsOf(stringtable);
    for (const way of primitivegroup.flatMap((group) => group.ways)) {
      const tags = tagsOf(way, read);
      const level = CLASS_OF.get(tags.highway);
      if (level === undefined || tags.area === 'yes') continue;
      const name = (tags['name:en'] || tags.name || tags.ref || '').trim();
      // Driveways and parking aisles. Many named sois have the class `service` too.
      if (level === SERVICE && tags.service && tags.service !== 'alley' && !name) continue;
      if (level === SERVICE && ['private', 'no'].includes(tags.access)) continue;
      let id = 0;
      ways.push({ level, name, nodes: way.refs.map((delta) => (id += delta)) });
    }
  }
  return ways;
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

async function writePack({ file, classes, cellDegrees }, streets) {
  const cells = new Map();
  const size = Math.round(cellDegrees * SCALE);
  for (const street of streets)
    if (classes.includes(street.level)) cutIntoCells(cells, size, street);
  await writeCells(file, size, cells, encode);
}

const path = await download();
const ways = await readWays(path);
const nodes = await readNodes(
  path,
  ways.map(({ nodes: ids }) => ids),
);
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

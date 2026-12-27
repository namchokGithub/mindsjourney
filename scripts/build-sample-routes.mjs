// Finds the routes of the synthetic sample and writes scripts/sample-routes.json. The sample itself
// comes from build-sample.mjs, which needs no network. Run this only after a change of the places.
// Needs Node 24. Roads come from two public OSRM servers, rails and ferries from Overpass, and the
// streets of the bear from the extract of Thailand. All of it is OpenStreetMap data.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { SCALE, blocksOf, download, readNodes, stringsOf, tagsOf } from './osm.mjs';
import { PLACES, ROADS, TRACKS } from './sample-places.mjs';

const cacheDir = fileURLToPath(new URL('../node_modules/.cache/osm/sample/', import.meta.url));
const OUT = new URL('sample-routes.json', import.meta.url);
const HEADERS = { 'User-Agent': 'sample-route-builder/1.0' };
const PROFILES = {
  car: 'https://router.project-osrm.org/route/v1/driving/',
  bike: 'https://routing.openstreetmap.de/routed-bike/route/v1/bike/',
  foot: 'https://routing.openstreetmap.de/routed-foot/route/v1/foot/',
};
const OVERPASS = 'https://overpass-api.de/api/interpreter';
const METERS = 111_195;

/** Points are [latitude, longitude]. Meters, flat, which is exact enough for the length of a street. */
const metersBetween = (a, b) =>
  Math.hypot(a[0] - b[0], (a[1] - b[1]) * Math.cos((a[0] * Math.PI) / 180)) * METERS;
const lengthOf = (line) =>
  line.reduce((sum, point, i) => sum + (i ? metersBetween(line[i - 1], point) : 0), 0);

/** Answers stay in the cache, so that a second run asks for the changed routes only. */
async function ask(name, url, init) {
  const id = createHash('sha256')
    .update(`${url}${init?.body ?? ''}`)
    .digest('hex')
    .slice(0, 8);
  const file = `${cacheDir}${name}-${id}.json`;
  const known = await readFile(file, 'utf8').catch(() => null);
  if (known) return JSON.parse(known);
  let response = await fetch(url, { headers: HEADERS, ...init });
  // The public servers ask for a pause when they are busy.
  for (let i = 0; i < 5 && [429, 504].includes(response.status); i++) {
    await new Promise((resolve) => setTimeout(resolve, 20_000));
    response = await fetch(url, { headers: HEADERS, ...init });
  }
  if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
  const text = await response.text();
  const json = JSON.parse(text);
  await writeFile(file, text);
  await new Promise((resolve) => setTimeout(resolve, 1000));
  return json;
}

/** Streets, rails, or ferry lines as a net of points. */
class Net {
  points = [];
  edges = [];
  #ids = new Map();
  #squares = new Map();

  #node(point) {
    const key = point.map((degrees) => degrees.toFixed(6)).join();
    const known = this.#ids.get(key);
    if (known !== undefined) return known;
    const node = this.points.length;
    this.#ids.set(key, node);
    this.points.push(point);
    this.edges.push([]);
    const square = this.#square(point).join();
    if (!this.#squares.has(square)) this.#squares.set(square, []);
    this.#squares.get(square).push(node);
    return node;
  }

  /** Squares of about 200 m. */
  #square = ([lat, lng]) => [Math.floor(lat / 0.002), Math.floor(lng / 0.002)];

  add(line) {
    const nodes = line.map((point) => this.#node(point));
    for (let i = 1; i < nodes.length; i++) {
      const [a, b] = [nodes[i - 1], nodes[i]];
      const meters = metersBetween(this.points[a], this.points[b]);
      this.edges[a].push([b, meters]);
      this.edges[b].push([a, meters]);
    }
  }

  /** Nodes within `reach` meters as [node, meters], the nearest first. */
  near(point, reach) {
    const [row, column] = this.#square(point);
    const steps = Math.ceil(reach / 200);
    const found = [];
    for (let i = -steps; i <= steps; i++)
      for (let j = -steps; j <= steps; j++)
        for (const node of this.#squares.get(`${row + i},${column + j}`) ?? []) {
          const meters = metersBetween(point, this.points[node]);
          if (meters <= reach) found.push([node, meters]);
        }
    return found.sort((a, b) => a[1] - b[1]);
  }

  /**
   * Joins tracks that lie next to each other, because the map keeps most switches apart from the
   * lines. The ends of a line reach further. A high price keeps the route on its track.
   */
  bridge() {
    const isEnd = this.edges.map((list) => list.length < 2);
    this.points.forEach((point, node) => {
      for (const [other, meters] of this.near(point, isEnd[node] ? 400 : 40)) {
        if (other === node) continue;
        this.edges[node].push([other, meters * 10]);
        this.edges[other].push([node, meters * 10]);
      }
    });
  }

  /** The cheapest way (Dijkstra) from one of `starts` to one of `ends`, both as [node, cost]. */
  path(starts, ends, costOf = (_a, _b, meters) => meters) {
    const goal = new Map(ends);
    const cost = new Map();
    const before = new Map();
    const queue = new Queue();
    const reach = (node, value, from) => {
      if (value >= (cost.get(node) ?? Infinity)) return;
      cost.set(node, value);
      before.set(node, from);
      queue.push(value, node);
    };
    for (const [node, extra] of starts) reach(node, extra, null);
    let [best, last] = [Infinity, null];
    while (queue.size > 0) {
      const [value, node] = queue.pop();
      if (value >= best) break;
      if (value > cost.get(node)) continue;
      if (goal.has(node) && value + goal.get(node) < best)
        [best, last] = [value + goal.get(node), node];
      for (const [next, meters] of this.edges[node])
        reach(next, value + costOf(node, next, meters), node);
    }
    const nodes = [];
    for (let node = last; node !== null; node = before.get(node)) nodes.push(node);
    return nodes.reverse();
  }
}

/** Binary heap with the smallest cost on top. */
class Queue {
  #heap = [];
  get size() {
    return this.#heap.length;
  }
  push(cost, value) {
    const heap = this.#heap;
    let i = heap.length;
    heap.push(null);
    for (; i > 0; i = (i - 1) >> 1) {
      const parent = heap[(i - 1) >> 1];
      if (parent[0] <= cost) break;
      heap[i] = parent;
    }
    heap[i] = [cost, value];
  }
  pop() {
    const heap = this.#heap;
    const top = heap[0];
    const last = heap.pop();
    if (heap.length === 0) return top;
    let i = 0;
    for (;;) {
      let child = 2 * i + 1;
      if (child >= heap.length) break;
      if (child + 1 < heap.length && heap[child + 1][0] < heap[child][0]) child++;
      if (heap[child][0] >= last[0]) break;
      heap[i] = heap[child];
      i = child;
    }
    heap[i] = last;
    return top;
  }
}

/** Reads the polyline format with six decimals. */
function decode(text) {
  const line = [];
  let [i, lat, lng] = [0, 0, 0];
  const next = () => {
    let [value, shift, byte] = [0, 0, 0];
    do {
      byte = text.charCodeAt(i++) - 63;
      value |= (byte & 31) << shift;
      shift += 5;
    } while (byte >= 32);
    return value & 1 ? ~(value >> 1) : value >> 1;
  };
  while (i < text.length) line.push([(lat += next()) / 1e6, (lng += next()) / 1e6]);
  return line;
}

async function routeOnRoad(key, [profile, ...via]) {
  const [from, to] = key.split('-').map((name) => PLACES[name].slice(0, 2));
  const stops = [from, ...via, to].map(([lat, lng]) => `${lng},${lat}`).join(';');
  const url = `${PROFILES[profile]}${stops}?overview=full&geometries=polyline6&continue_straight=true`;
  return decode((await ask(key, url)).routes[0].geometry);
}

async function routeOnTrack(key, filter) {
  const [from, to] = key.split('-').map((name) => PLACES[name].slice(0, 2));
  // A line can leave the box of its two ends, as the Shinkansen does on its way along the coast.
  const span = Math.max(Math.abs(from[0] - to[0]), Math.abs(from[1] - to[1]));
  const margin = Math.max(0.03, span * 0.15);
  const box = [Math.min, Math.min, Math.max, Math.max].map((pick, i) =>
    (pick(from[i % 2], to[i % 2]) + (i < 2 ? -margin : margin)).toFixed(3),
  );
  const query = `[out:json][timeout:120];way${filter}(${box});out skel geom;`;
  const { elements } = await ask(key, OVERPASS, {
    method: 'POST',
    body: new URLSearchParams({ data: query }),
  });
  const net = new Net();
  for (const { geometry } of elements) net.add(geometry.map(({ lat, lon }) => [lat, lon]));
  net.bridge();
  // Stations have many tracks and not all of them lead on, so every track nearby may be the start.
  const ends = [from, to].map((point) => net.near(point, 1200).map(([node, m]) => [node, m * 10]));
  return net.path(...ends).map((node) => net.points[node]);
}

/** The bear: a face with two ears, in units of its size. x goes right and y goes up. */
const BEAR = { lat: 13.79974, lng: 100.58237, meters: 6000 };
const round = (x, y, width, height = width) =>
  Array.from({ length: 41 }, (_, i) => {
    const turn = (i / 20) * Math.PI;
    return [x + width * Math.cos(turn), y + height * Math.sin(turn)];
  });
const FEATURES = {
  leftEye: { line: round(-0.4, 0.2, 0.1, 0.11), isClosed: true },
  rightEye: { line: round(0.4, 0.2, 0.1, 0.11), isClosed: true },
  nose: { line: round(0, -0.14, 0.19, 0.12), isClosed: true },
  mouth: {
    line: [
      [-0.34, -0.4],
      [-0.26, -0.52],
      [-0.13, -0.55],
      [0, -0.46],
      [0.13, -0.55],
      [0.26, -0.52],
      [0.34, -0.4],
    ],
    isClosed: false,
  },
};

function outlineOfHead() {
  const [width, ear] = [1.12, { x: 0.88, y: 0.84, size: 0.42 }];
  const line = [];
  const hasEar = { left: false, right: false };
  for (let i = 0; i < 720; i++) {
    const turn = -Math.PI / 2 - (i / 360) * Math.PI;
    const [x, y] = [width * Math.cos(turn), Math.sin(turn)];
    const side = x < 0 ? 'left' : 'right';
    const earX = x < 0 ? -ear.x : ear.x;
    if (Math.hypot(x - earX, y - ear.y) >= ear.size) {
      line.push([x, y]);
    } else if (!hasEar[side]) {
      hasEar[side] = true;
      const arc = Array.from({ length: 720 }, (_, k) => {
        const angle = -(k / 360) * Math.PI;
        const point = [earX + ear.size * Math.cos(angle), ear.y + ear.size * Math.sin(angle)];
        return (point[0] / width) ** 2 + point[1] ** 2 < 1 ? null : point;
      });
      const first = arc.findIndex((point, k) => point && !arc.at(k - 1));
      line.push(...[...arc.slice(first), ...arc.slice(0, first)].filter(Boolean));
    }
  }
  return [...line, line[0]];
}

/** Moves a drawing to its place on the map, with a point every 40 m. */
function toMap(line, dx = 0, dy = 0) {
  const degrees = BEAR.meters / METERS;
  const points = line.map(([x, y]) => [
    BEAR.lat + (y + dy) * degrees,
    BEAR.lng + ((x + dx) * degrees) / Math.cos((BEAR.lat * Math.PI) / 180),
  ]);
  return points.slice(1).flatMap((to, i) => {
    const from = points[i];
    const count = Math.max(1, Math.ceil(metersBetween(from, to) / 40));
    return Array.from({ length: count }, (_, k) => [
      from[0] + ((to[0] - from[0]) * (k + 1)) / count,
      from[1] + ((to[1] - from[1]) * (k + 1)) / count,
    ]);
  });
}

const STREETS = new Set(
  'trunk primary secondary tertiary residential unclassified living_street service cycleway'
    .split(' ')
    .flatMap((name) => [name, `${name}_link`]),
);

async function readStreets() {
  const file = `${cacheDir}bear-streets.json`;
  const known = await readFile(file, 'utf8').catch(() => null);
  if (known) return JSON.parse(known);
  const path = await download();
  const ways = [];
  for await (const { stringtable, primitivegroup } of blocksOf(path)) {
    const read = stringsOf(stringtable);
    for (const way of primitivegroup.flatMap((group) => group.ways)) {
      const { highway, area, service, access } = tagsOf(way, read);
      if (!STREETS.has(highway) || area === 'yes' || ['private', 'no'].includes(access)) continue;
      if (service && service !== 'alley') continue;
      let id = 0;
      ways.push(way.refs.map((delta) => (id += delta)));
    }
  }
  const nodes = await readNodes(path, ways);
  const streets = ways
    .map((ids) => ids.map((id) => nodes.at(id).map((n) => n / SCALE)).map(([x, y]) => [y, x]))
    .filter(([[lat, lng]]) => Math.abs(lat - BEAR.lat) < 0.1 && Math.abs(lng - BEAR.lng) < 0.1);
  await writeFile(file, JSON.stringify(streets));
  return streets;
}

/** Mean and largest distance in meters from the points of one line to another line. */
function distanceOf(line, target) {
  const all = line.map((point) => Math.min(...target.map((other) => metersBetween(point, other))));
  return Math.sqrt(all.reduce((sum, meters) => sum + meters ** 2, 0) / all.length);
}

/**
 * Follows a drawing on real streets. Every meter costs more the further it is from the drawing.
 * `every` is the distance between the points that the route has to pass.
 */
function trace(net, drawing, { every, tolerance, isClosed, detour }) {
  const target = new Net();
  target.add(drawing);
  const offsets = new Map();
  const offset = (node) => {
    if (!offsets.has(node)) offsets.set(node, target.near(net.points[node], 800)[0]?.[1] ?? 800);
    return offsets.get(node);
  };
  const costOf = (a, b, meters) => meters * (1 + ((offset(a) + offset(b)) / 2 / tolerance) ** 2);
  const count = Math.max(4, Math.round((drawing.length * 40) / every));
  const stops = Array.from({ length: isClosed ? count : count + 1 }, (_, i) => {
    const point = drawing[Math.min(drawing.length - 1, Math.floor((i * drawing.length) / count))];
    // A dead end has one neighbor. Parts without a way out have few streets around them.
    return net.near(point, 800).find(([node]) => net.edges[node].length > 1 && net.isMain[node])[0];
  });
  if (isClosed) stops.push(stops[0]);
  const nodes = [stops[0]];
  for (let i = 1; i < stops.length; i++) {
    for (const node of net.path([[stops[i - 1], 0]], [[stops[i], 0]], costOf).slice(1)) {
      // Into a side street and back out of it again.
      if (nodes.at(-2) === node) nodes.pop();
      else nodes.push(node);
    }
  }
  const line = nodes.map((node) => net.points[node]);
  for (let i = 0; i < line.length; i++) {
    let meters = 0;
    for (let j = i + 1; j < line.length; j++) {
      meters += metersBetween(line[j - 1], line[j]);
      if (meters > detour) break;
      if (line[j] !== line[i]) continue;
      line.splice(i + 1, j - i);
      [j, meters] = [i, 0];
    }
  }
  return line;
}

/** Marks the largest part of the net in which every street leads to every other. */
function markMain(net) {
  const part = new Int32Array(net.points.length).fill(-1);
  const sizes = [];
  for (let first = 0; first < part.length; first++) {
    if (part[first] >= 0) continue;
    const open = [first];
    part[first] = sizes.length;
    let size = 0;
    while (open.length > 0) {
      size++;
      for (const [next] of net.edges[open.pop()]) {
        if (part[next] >= 0) continue;
        part[next] = sizes.length;
        open.push(next);
      }
    }
    sizes.push(size);
  }
  const main = sizes.indexOf(Math.max(...sizes));
  net.isMain = Array.from(part, (p) => p === main);
}

async function drawBear() {
  const net = new Net();
  for (const street of await readStreets()) net.add(street);
  markMain(net);
  const outline = trace(net, toMap(outlineOfHead()), {
    every: BEAR.meters * 0.18,
    tolerance: BEAR.meters * 0.02,
    isClosed: true,
    detour: 1500,
  });
  const routes = {};
  for (const [name, { line, isClosed }] of Object.entries(FEATURES)) {
    // Moves the eyes, the nose, and the mouth by up to 450 m to where the streets fit best.
    let best = Infinity;
    for (let i = -3; i <= 3; i++) {
      for (let j = -3; j <= 3; j++) {
        const drawing = toMap(line, i * 0.025, j * 0.025);
        const options = { every: BEAR.meters * 0.1, tolerance: BEAR.meters * 0.012, detour: 0 };
        const route = trace(net, drawing, { ...options, isClosed });
        if (route.length < 5) continue;
        const extra = Math.max(0, lengthOf(route) / (drawing.length * 40) - 1.3);
        const error =
          distanceOf(route, drawing) +
          distanceOf(drawing, route) * 2 +
          extra * 100 +
          Math.hypot(i, j) * 4;
        if (error < best) [best, routes[name]] = [error, route];
      }
    }
  }
  return { outline, ...routes };
}

/** The part of the outline from one place to another, the short way around. */
function alongOutline(outline, from, to) {
  const indexOf = (name) => {
    const meters = outline.map((point) => metersBetween(point, PLACES[name]));
    return meters.indexOf(Math.min(...meters));
  };
  const ring = outline.slice(0, -1);
  const turned = [...ring.slice(indexOf(from) % ring.length), ...ring.slice(0, indexOf(from))];
  const end = turned.indexOf(ring[indexOf(to) % ring.length]);
  const ways = [turned.slice(0, end + 1), [turned[0], ...turned.slice(end).reverse()]];
  return ways.sort((a, b) => lengthOf(a) - lengthOf(b))[0];
}

/** Douglas-Peucker. A long drive has room for fewer points than a walk. */
function simplify(line) {
  const kilometers = lengthOf(line) / 1000;
  const tolerance = kilometers < 60 ? 12 : kilometers < 150 ? 20 : 50;
  const keep = new Set([0, line.length - 1]);
  const open = [[0, line.length - 1]];
  while (open.length > 0) {
    const [from, to] = open.pop();
    const flat = Math.cos((line[from][0] * Math.PI) / 180);
    const at = (i) => [
      (line[i][1] - line[from][1]) * flat * METERS,
      (line[i][0] - line[from][0]) * METERS,
    ];
    const [dx, dy] = at(to);
    const square = dx * dx + dy * dy;
    let [worst, middle] = [tolerance, -1];
    for (let i = from + 1; i < to; i++) {
      const [x, y] = at(i);
      const t = square ? Math.min(1, Math.max(0, (x * dx + y * dy) / square)) : 0;
      const away = Math.hypot(x - dx * t, y - dy * t);
      if (away > worst) [worst, middle] = [away, i];
    }
    if (middle < 0) continue;
    keep.add(middle);
    open.push([from, middle], [middle, to]);
  }
  return line.filter((_, i) => keep.has(i));
}

await mkdir(cacheDir, { recursive: true });
const routes = {};
const bear = await drawBear();
const home = bear.outline.map((point) => metersBetween(point, PLACES.home));
const start = home.indexOf(Math.min(...home));
routes.outline = [...bear.outline.slice(start), ...bear.outline.slice(1, start + 1)];
for (const name of Object.keys(FEATURES)) routes[name] = bear[name];
for (const [from, to] of [
  ['home', 'work'],
  ['home', 'gym'],
  ['gym', 'work'],
  ['home', 'cafe'],
])
  routes[`${from}-${to}`] = alongOutline(bear.outline, from, to);
for (const [key, options] of Object.entries(ROADS)) routes[key] = await routeOnRoad(key, options);
for (const [key, filter] of Object.entries(TRACKS)) routes[key] = await routeOnTrack(key, filter);

const lines = Object.entries(routes).map(([key, route]) => {
  if (route.length < 2) throw new Error(`${key}: no route`);
  const line = simplify(route);
  const ends = key.split('-').map((name) => PLACES[name]);
  const gaps = ends[1]
    ? [metersBetween(ends[0], line[0]), metersBetween(ends[1], line.at(-1))].map(Math.round)
    : [];
  const straight = ends[1] ? metersBetween(...ends) / 1000 : 0;
  console.log(
    key.padEnd(26),
    `${(lengthOf(line) / 1000).toFixed(1)} km`.padStart(10),
    `straight ${straight.toFixed(1)}`.padStart(15),
    `${line.length} points`.padStart(13),
    `ends ${gaps.join(' and ')} m away`,
  );
  const numbers = line.flat().map((degrees) => Math.round(degrees * SCALE) / SCALE);
  return `  ${JSON.stringify(key)}: ${JSON.stringify(numbers)}`;
});
await writeFile(OUT, `{\n${lines.join(',\n')}\n}\n`);

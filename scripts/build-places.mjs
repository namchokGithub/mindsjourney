// Builds the pack with points of interest in public/map/ from the OpenStreetMap extract of Thailand
// by Geofabrik. Needs Node 24.
import { gzipSync } from 'node:zlib';
import { SCALE, blocksOf, download, readNodes, stringsOf, tagsOf, writeCells } from './osm.mjs';

const FILE = 'places-thailand-1.pack';
const CELL_DEGREES = 0.08;
const STEPS_PER_METER = SCALE / 111_200;
const WAY = 1;

/** The names are the ones in src/globe/poi-cells.ts. The first match counts. */
const KINDS = {
  airport: { aeroway: ['aerodrome'] },
  station: { railway: ['station', 'halt'] },
  bus: { amenity: ['bus_station'] },
  pier: { amenity: ['ferry_terminal'] },
  sight: {
    tourism: ['attraction', 'museum', 'viewpoint', 'zoo', 'theme_park', 'gallery', 'aquarium'],
    historic: ['monument', 'castle', 'ruins', 'archaeological_site', 'fort', 'city_gate', 'palace'],
  },
  temple: { amenity: ['place_of_worship'] },
  water: { natural: ['beach', 'waterfall'], waterway: ['waterfall'] },
  peak: { natural: ['peak', 'cave_entrance'] },
  park: { leisure: ['park', 'nature_reserve'], boundary: ['national_park'] },
  mall: { shop: ['mall', 'department_store'] },
  market: { amenity: ['marketplace'] },
  hospital: { amenity: ['hospital'] },
  university: { amenity: ['university', 'college'] },
  school: { amenity: ['school'] },
  office: { amenity: ['police', 'post_office', 'townhall'] },
  fuel: { amenity: ['fuel'] },
  hotel: { tourism: ['hotel', 'hostel', 'guest_house', 'motel', 'resort', 'camp_site'] },
  cafe: { amenity: ['cafe', 'ice_cream'] },
  food: { amenity: ['restaurant', 'fast_food', 'food_court', 'bar', 'pub'] },
  pharmacy: { amenity: ['pharmacy'] },
};
/** The same place is often in the file twice, as a point and as an outline. */
const SAME_PLACE_METERS = { airport: 5000, station: 400, university: 600, park: 600 };
const SAME_PLACE_DEFAULT = 60;

function placeOf(tags) {
  const name = (tags['name:en'] || tags.name || '').trim().replace(/\s+/g, ' ');
  if (!name) return null;
  const match = Object.entries(KINDS).find(([, rules]) =>
    Object.entries(rules).some(([key, values]) => values.includes(tags[key])),
  );
  const kind = match?.[0] ?? (tags.shop && tags.shop !== 'vacant' ? 'shop' : null);
  // A page in Wikipedia or Wikidata is the best sign that people look for a place.
  return kind && { kind, name, isNotable: Boolean(tags.wikidata || tags.wikipedia) };
}

/** Points have their position. Outlines have the ids of their nodes, and relations of their ways. */
async function readPlaces(path) {
  const places = [];
  for await (const block of blocksOf(path)) {
    const { granularity = 100, lat_offset = 0, lon_offset = 0 } = block;
    const read = stringsOf(block.stringtable);
    for (const { dense, ways, relations } of block.primitivegroup) {
      let [at, lat, lon] = [0, 0, 0];
      for (let i = 0; dense?.keys_vals?.length && i < dense.id.length; i++) {
        lat += dense.lat[i];
        lon += dense.lon[i];
        const tags = {};
        for (; dense.keys_vals[at] !== 0; at += 2)
          tags[read(dense.keys_vals[at])] = read(dense.keys_vals[at + 1]);
        at++;
        const place = placeOf(tags);
        if (!place) continue;
        const x = Math.round((lon_offset + granularity * lon) * 1e-9 * SCALE);
        const y = Math.round((lat_offset + granularity * lat) * 1e-9 * SCALE);
        places.push({ ...place, x, y });
      }
      for (const way of ways ?? []) {
        const place = placeOf(tagsOf(way, read));
        let id = 0;
        if (place) places.push({ ...place, nodes: way.refs.map((delta) => (id += delta)) });
      }
      for (const relation of relations ?? []) {
        const place = placeOf(tagsOf(relation, read));
        if (!place) continue;
        let id = 0;
        const ids = relation.memids.map((delta) => (id += delta));
        places.push({ ...place, ways: ids.filter((_, i) => relation.types[i] === WAY) });
      }
    }
  }
  return places;
}

/** Relations come after the ways in the file, so their ways need another pass. */
async function addNodesOfRelations(path, places) {
  const wanted = new Map();
  for (const { ways } of places) for (const id of ways ?? []) wanted.set(id, []);
  for await (const { primitivegroup } of blocksOf(path))
    for (const { id, refs } of primitivegroup.flatMap(({ ways }) => ways ?? [])) {
      if (!wanted.has(id)) continue;
      let node = 0;
      wanted.set(
        id,
        refs.map((delta) => (node += delta)),
      );
    }
  for (const place of places)
    if (place.ways) place.nodes = place.ways.flatMap((id) => wanted.get(id));
}

/** The middle of the box around an outline. Nodes outside the extract have no position. */
function middleOf(points) {
  const known = points.filter(([x]) => x > 0);
  if (known.length === 0) return null;
  const middle = (k) => {
    const values = known.map((point) => point[k]);
    const low = values.reduce((a, b) => Math.min(a, b));
    const high = values.reduce((a, b) => Math.max(a, b));
    return Math.round((low + high) / 2);
  };
  return { x: middle(0), y: middle(1) };
}

function withoutRepeats(places) {
  const groups = Map.groupBy(places, ({ kind, name }) => `${kind} ${name.toLowerCase()}`);
  return [...groups.values()].flatMap((group) => {
    const kept = [];
    for (const place of group.toSorted((a, b) => b.isNotable - a.isNotable)) {
      const reach = (SAME_PLACE_METERS[place.kind] ?? SAME_PLACE_DEFAULT) * STEPS_PER_METER;
      if (!kept.some(({ x, y }) => Math.hypot(x - place.x, y - place.y) < reach)) kept.push(place);
    }
    return kept;
  });
}

/** A fixed order that has nothing to do with the position, so that no corner of a cell wins. */
function shuffleKey(text) {
  let hash = 2_166_136_261;
  for (const character of text) hash = Math.imul(hash ^ character.codePointAt(0), 16_777_619);
  hash = Math.imul(hash ^ (hash >>> 15), 2_246_822_507);
  return (hash ^ (hash >>> 13)) >>> 0;
}

/** Notable places first. */
const encode = (places, [originX, originY]) =>
  gzipSync(
    JSON.stringify(
      places
        .map((place) => ({ ...place, key: shuffleKey(`${place.name}${place.x}${place.y}`) }))
        .sort((a, b) => b.isNotable - a.isNotable || a.key - b.key)
        .map(({ kind, isNotable, x, y, name }) => [
          kind,
          Number(isNotable),
          x - originX,
          y - originY,
          name,
        ]),
    ),
    { level: 9 },
  );

const path = await download();
const found = await readPlaces(path);
await addNodesOfRelations(path, found);
const outlines = found.flatMap(({ nodes }) => (nodes ? [nodes] : []));
const nodes = await readNodes(path, outlines);
const located = found.flatMap((place) => {
  const at = place.nodes ? middleOf(place.nodes.map(nodes.at)) : place;
  return at ? [{ ...place, x: at.x, y: at.y }] : [];
});
const places = withoutRepeats(located);
console.log(
  `${found.length} places, ${located.length} with a position, ${places.length} different`,
);
const counts = Map.groupBy(places, ({ kind }) => kind);
for (const [kind, list] of counts)
  console.log(`  ${kind}: ${list.length}, notable ${list.filter((p) => p.isNotable).length}`);

const size = Math.round(CELL_DEGREES * SCALE);
const cells = Map.groupBy(places, ({ x, y }) => `${Math.floor(x / size)} ${Math.floor(y / size)}`);
console.log(`at most ${Math.max(...[...cells.values()].map((l) => l.length))} in a cell`);
await writeCells(FILE, size, cells, encode);

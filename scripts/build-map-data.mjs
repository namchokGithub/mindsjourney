// Downloads Natural Earth (public domain) and packs it into public/map/. Run it with `pnpm map-data`.
// Line files: for each line, a varint vertex count, then zigzag varint deltas of lng and lat * 10,000.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const VERSION = 'v5.1.2';
const SOURCE = `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/${VERSION}/geojson`;
const SCALE = 10_000;
const cacheDir = fileURLToPath(
  new URL(`../node_modules/.cache/natural-earth-${VERSION}/`, import.meta.url),
);
const outputDir = fileURLToPath(new URL('../public/map/', import.meta.url));

const LINE_LAYERS = {
  coastline: 'ne_10m_coastline',
  boundaries: 'ne_10m_admin_0_boundary_lines_land',
  provinces: 'ne_10m_admin_1_states_provinces_lines',
  roads: 'ne_10m_roads',
  urban: 'ne_10m_urban_areas',
  rivers: 'ne_10m_rivers_lake_centerlines',
};

async function load(name) {
  const cached = `${cacheDir}${name}.json`;
  try {
    return JSON.parse(await readFile(cached, 'utf8'));
  } catch {
    const response = await fetch(`${SOURCE}/${name}.geojson`);
    if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
    const text = await response.text();
    await writeFile(cached, text);
    return JSON.parse(text);
  }
}

function linesOf(coordinates) {
  if (coordinates.length === 0) return [];
  return typeof coordinates[0][0] === 'number' ? [coordinates] : coordinates.flatMap(linesOf);
}

function pack(lines) {
  const bytes = [];
  const writeVarint = (value) => {
    let rest = value;
    while (rest > 127) {
      bytes.push((rest & 127) | 128);
      rest >>>= 7;
    }
    bytes.push(rest);
  };
  const writeSigned = (value) => writeVarint(((value << 1) ^ (value >> 31)) >>> 0);
  for (const line of lines) {
    const points = line.map(([lng, lat]) => [Math.round(lng * SCALE), Math.round(lat * SCALE)]);
    const kept = points.filter(
      (point, i) => i === 0 || point[0] !== points[i - 1][0] || point[1] !== points[i - 1][1],
    );
    writeVarint(kept.length);
    let [previousLng, previousLat] = [0, 0];
    for (const [lng, lat] of kept) {
      writeSigned(lng - previousLng);
      writeSigned(lat - previousLat);
      [previousLng, previousLat] = [lng, lat];
    }
  }
  return Uint8Array.from(bytes);
}

/** Drops points that are closer than `tolerance` degrees to the line between the ones that stay. */
function simplifyRing(ring, tolerance) {
  const last = ring.length - 1;
  const distanceTo = (point, a, b) => {
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const length = Math.hypot(dx, dy);
    if (length === 0) return Math.hypot(point[0] - a[0], point[1] - a[1]);
    return Math.abs(dx * (a[1] - point[1]) - (a[0] - point[0]) * dy) / length;
  };
  const kept = new Set([0, last]);
  const stack = [[0, last]];
  while (stack.length > 0) {
    const [from, to] = stack.pop();
    let farthest = -1;
    let most = tolerance;
    for (let i = from + 1; i < to; i++) {
      const distance = distanceTo(ring[i], ring[from], ring[to]);
      if (distance > most) [farthest, most] = [i, distance];
    }
    if (farthest < 0) continue;
    kept.add(farthest);
    stack.push([from, farthest], [farthest, to]);
  }
  return ring.filter((_, i) => kept.has(i));
}

async function save(name, data) {
  await writeFile(`${outputDir}${name}`, data);
  console.log(name, `${Math.round(data.length / 1024)} KB`);
}

await mkdir(cacheDir, { recursive: true });
await mkdir(outputDir, { recursive: true });

const [countries, cities] = await Promise.all([
  load('ne_50m_admin_0_countries'),
  load('ne_10m_populated_places_simple'),
]);

// ISO_A2 is -99 for France and Norway. ISO_A2_EH is not, but a few territories have neither.
// Two territories have the code of Australia, and every code must belong to one entry.
const SHARED_CODES = new Set(['IOA', 'ATC']);
const codeOf = ({ ISO_A2_EH, ADM0_A3 }) =>
  ISO_A2_EH === '-99' || SHARED_CODES.has(ADM0_A3) ? ADM0_A3 : ISO_A2_EH;
const rings = [];
const countryList = countries.features.map(({ properties, geometry }) => {
  const polygons = geometry.type === 'MultiPolygon' ? geometry.coordinates : [geometry.coordinates];
  rings.push(...polygons.flat());
  return {
    code: codeOf(properties),
    name: properties.NAME_LONG,
    ringCounts: polygons.map((polygon) => polygon.length),
  };
});
await save('countries.json', JSON.stringify(countryList));
await save('countries.bin', pack(rings));

const codeByA3 = new Map(
  countries.features.map(({ properties }) => [properties.ADM0_A3, codeOf(properties)]),
);
const cityList = cities.features
  .map(({ properties: city }) => [
    city.name,
    Number(city.latitude.toFixed(4)),
    Number(city.longitude.toFixed(4)),
    codeByA3.get(city.adm0_a3) ?? city.iso_a2,
    Math.max(0, city.pop_max),
  ])
  .sort((a, b) => b[4] - a[4]);
await save('cities.json', JSON.stringify(cityList));

for (const [name, source] of Object.entries(LINE_LAYERS)) {
  const { features } = await load(source);
  await save(
    `${name}.bin`,
    pack(features.flatMap(({ geometry }) => (geometry ? linesOf(geometry.coordinates) : []))),
  );
}

// Provinces and states as areas. The names, then the rings, in one file: the length of the JSON as
// 4 bytes, the JSON, and the lines. The app loads it only when the user opens the progress.
const REGION_TOLERANCE = 0.005;
/** Ends every ring, so that fewer points are no area. */
const MIN_RING = 4;
const KINDS = { Province: 'province', State: 'state', Prefecture: 'prefecture' };
const { features: regionFeatures } = await load('ne_10m_admin_1_states_provinces');
const regionsByCode = Map.groupBy(
  // A few islands have no name, and a few bases belong to no country on the map.
  regionFeatures.filter(
    ({ properties: { adm0_a3, name, name_en } }) => codeByA3.has(adm0_a3) && (name_en || name),
  ),
  ({ properties }) => codeByA3.get(properties.adm0_a3),
);
/**
 * The English names repeat in some countries, such as Kyiv the city and Kyiv the region. Those get
 * their local name, or else their kind or a number.
 */
function nameRegions(regions) {
  const isUnique = (names, name) => names.filter((other) => other === name).length === 1;
  const full = regions.map(({ properties }) => properties.name_en || properties.name);
  // The app says what the regions are, so "Kyōto" is enough.
  const short = full.map((name) => name.replace(/ (Prefecture|Province)$/, ''));
  const english = full.map((name, i) => (isUnique(short, short[i]) ? short[i] : name));
  const local = regions.map(({ properties }) => properties.name || properties.name_en);
  const names = english.map((name, i) => (isUnique(english, name) ? name : local[i]));
  const withKind = names.map((name, i) => {
    const kind = regions[i].properties.type_en?.split('|')[0];
    return isUnique(names, name) || !kind ? name : `${name} (${kind})`;
  });
  return withKind.map((name, i) => {
    const earlier = withKind.slice(0, i).filter((other) => other === name).length;
    return earlier > 0 ? `${name} ${earlier + 1}` : name;
  });
}
const regionRings = [];
const progressCountries = countries.features.map(({ properties }) => {
  const code = codeOf(properties);
  const regions = regionsByCode.get(code) ?? [];
  const names = nameRegions(regions);
  const types = Map.groupBy(regions, (region) => region.properties.type_en);
  const [type] = [...types].sort((a, b) => b[1].length - a[1].length)[0] ?? [];
  const isMostly = (types.get(type)?.length ?? 0) > regions.length / 2;
  return {
    code,
    // Natural Earth has a continent for islands in the open sea.
    continent: properties.CONTINENT.startsWith('Seven seas')
      ? properties.REGION_UN.replace('Americas', 'South America')
      : properties.CONTINENT,
    kind: (isMostly && KINDS[type]) || 'region',
    regions: regions.map(({ geometry }, i) => {
      const polygons =
        geometry.type === 'MultiPolygon' ? geometry.coordinates : [geometry.coordinates];
      const simple = polygons
        .map((polygon) =>
          polygon
            .map((ring) => simplifyRing(ring, REGION_TOLERANCE))
            .filter((ring) => ring.length >= MIN_RING),
        )
        // Without its outline a polygon is too small to matter.
        .filter(
          (rings, p) =>
            rings.length > 0 && simplifyRing(polygons[p][0], REGION_TOLERANCE).length >= MIN_RING,
        );
      const kept = simple.length > 0 ? simple : polygons;
      regionRings.push(...kept.flat());
      return { name: names[i], ringCounts: kept.map((rings) => rings.length) };
    }),
  };
});
const regionNames = new TextEncoder().encode(JSON.stringify(progressCountries));
const regionLines = pack(regionRings);
const regionPack = new Uint8Array(4 + regionNames.length + regionLines.length);
new DataView(regionPack.buffer).setUint32(0, regionNames.length);
regionPack.set(regionNames, 4);
regionPack.set(regionLines, 4 + regionNames.length);
await save('regions-world-2.pack', regionPack);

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
const codeOf = ({ ISO_A2_EH, ADM0_A3 }) => (ISO_A2_EH === '-99' ? ADM0_A3 : ISO_A2_EH);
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

import type { City, Country } from './place-lookup';

const SCALE = 10_000;

export type CountryEntry = { code: string; name: string; ringCounts: number[] };
export type CityEntry = [
  name: string,
  lat: number,
  lng: number,
  countryCode: string,
  population: number,
];

/** Reads the line format that scripts/build-map-data.mjs writes. Lines hold lng, lat pairs. */
export function decodeLines(bytes: Uint8Array): Float64Array[] {
  const lines: Float64Array[] = [];
  let position = 0;
  const readVarint = () => {
    let value = 0;
    let shift = 0;
    let byte: number;
    do {
      byte = bytes[position++];
      value |= (byte & 127) << shift;
      shift += 7;
    } while (byte > 127);
    return value >>> 0;
  };
  const readSigned = () => {
    const value = readVarint();
    return (value >>> 1) ^ -(value & 1);
  };
  while (position < bytes.length) {
    const line = new Float64Array(readVarint() * 2);
    let lng = 0;
    let lat = 0;
    for (let i = 0; i < line.length; i += 2) {
      lng += readSigned();
      lat += readSigned();
      line[i] = lng / SCALE;
      line[i + 1] = lat / SCALE;
    }
    lines.push(line);
  }
  return lines;
}

export function decodeCountries(entries: CountryEntry[], rings: Float64Array[]): Country[] {
  let next = 0;
  return entries.map(({ code, name, ringCounts }) => ({
    code,
    name,
    polygons: ringCounts.map((count) => rings.slice(next, (next += count))),
  }));
}

export function parseCities(entries: CityEntry[]): City[] {
  return entries.map(([name, lat, lng, countryCode, population]) => ({
    name,
    lat,
    lng,
    countryCode,
    population,
  }));
}

async function fetchMapFile(name: string): Promise<Response> {
  const response = await fetch(`${import.meta.env.BASE_URL}map/${name}`);
  if (!response.ok) throw new Error(`Map file ${name} is missing (${response.status})`);
  return response;
}

export async function fetchLines(name: string): Promise<Float64Array[]> {
  return decodeLines(new Uint8Array(await (await fetchMapFile(`${name}.bin`)).arrayBuffer()));
}

export async function fetchCountries(): Promise<Country[]> {
  const [entries, rings] = await Promise.all([
    fetchMapFile('countries.json').then((response) => response.json() as Promise<CountryEntry[]>),
    fetchLines('countries'),
  ]);
  return decodeCountries(entries, rings);
}

export async function fetchCities(): Promise<City[]> {
  return parseCities((await (await fetchMapFile('cities.json')).json()) as CityEntry[]);
}

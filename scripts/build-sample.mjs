// Writes synthetic Timeline exports. No real location history is involved. The routes follow real
// roads, rails, and ferry lines from sample-routes.json, which build-sample-routes.mjs makes.
//   node scripts/build-sample.mjs                                   public/sample/Timeline.json
//   node scripts/build-sample.mjs --sample years                    public/sample/Timeline-5-years.json
//   node scripts/build-sample.mjs --out FILE --format ios           the same trips as an iOS export
//   node scripts/build-sample.mjs --out FILE --mb 100               a large file for load tests
import { createWriteStream } from 'node:fs';
import { mkdir, readFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { parseArgs } from 'node:util';
import { months } from './sample-months.mjs';
import { PLACES } from './sample-places.mjs';
import { years } from './sample-years.mjs';

const { values: options } = parseArgs({
  options: {
    sample: { type: 'string', default: 'months' },
    out: { type: 'string' },
    format: { type: 'string', default: 'android' },
    mb: { type: 'string', default: '0' },
  },
});
const plan = { months, years }[options.sample];
if (!plan) throw new Error('--sample is months or years');
const out = options.out ?? plan.out;
const isIos = options.format === 'ios';
const MINUTE = 60_000;
const routes = JSON.parse(await readFile(new URL('sample-routes.json', import.meta.url), 'utf8'));

let seed = 20240401;
function random() {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Speeds in km/h, the second one for trips of more than 60 km. */
const KMH = {
  WALKING: [4.5],
  RUNNING: [10],
  CYCLING: [18],
  MOTORCYCLING: [32],
  IN_PASSENGER_VEHICLE: [35, 85],
  IN_BUS: [25, 70],
  IN_TRAIN: [60, 190],
  IN_SUBWAY: [33],
  IN_TRAM: [25],
  IN_FERRY: [30],
  FLYING: [760, 760],
};
/** Longest time between two recorded points. The app takes 30 minutes without a point for a gap. */
const MAX_PAUSE = 5 * MINUTE;

function distanceKm([lat1, lng1], [lat2, lng2]) {
  const r = Math.PI / 180;
  const h =
    Math.sin(((lat2 - lat1) * r) / 2) ** 2 +
    Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(((lng2 - lng1) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

/** The points of a route. A route is stored once and serves the way back too. */
function routeOf(from, to, name) {
  const numbers = routes[name] ?? routes[`${to}-${from}`];
  if (!numbers) throw new Error(`No route from ${from} to ${to}`);
  const line = Array.from({ length: numbers.length / 2 }, (_, i) =>
    numbers.slice(i * 2, i * 2 + 2),
  );
  return routes[name] ? line : line.reverse();
}

const pad = (n, w = 2) => String(n).padStart(w, '0');
function stamp(time, offset) {
  const d = new Date(time + offset * MINUTE);
  const ahead = Math.abs(offset);
  const zone = `${offset < 0 ? '-' : '+'}${pad(Math.floor(ahead / 60))}:${pad(ahead % 60)}`;
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}.000${zone}`;
}
const at = (lat, lng) =>
  isIos ? `geo:${lat.toFixed(6)},${lng.toFixed(6)}` : `${lat.toFixed(7)}°, ${lng.toFixed(7)}°`;
const wrap = (lat, lng) => (isIos ? at(lat, lng) : { latLng: at(lat, lng) });
const number = (n) => (isIos ? n.toFixed(6) : n);

/** The segments of one run of the plan that starts at `origin`. */
function buildCycle(origin) {
  const segments = [];
  const track = [];
  let now = origin;
  let here = plan.home;

  const span = (start, end, offset) => ({
    startTime: stamp(start, offset),
    endTime: stamp(end, offset),
    ...(isIos
      ? {}
      : { startTimeTimezoneUtcOffsetMinutes: offset, endTimeTimezoneUtcOffsetMinutes: offset }),
  });
  const stayUntil = (day, hour, minute = 0) => {
    const [lat, lng, offset, kind = 'UNKNOWN'] = PLACES[here];
    const local = origin + 420 * MINUTE - offset * MINUTE;
    const end = Math.max(
      now + 10 * MINUTE,
      local + ((day * 24 + hour) * 60 + minute + Math.floor(random() * 14)) * MINUTE,
    );
    const type = isIos
      ? { INFERRED_HOME: 'Home', INFERRED_WORK: 'Work', UNKNOWN: 'Unknown' }[kind]
      : kind;
    segments.push({
      ...span(now, end, offset),
      visit: {
        hierarchyLevel: isIos ? '0' : 0,
        probability: number(0.9),
        topCandidate: {
          [isIos ? 'placeID' : 'placeId']: `sample-${here}`,
          semanticType: type,
          probability: number(0.7),
          placeLocation: wrap(lat, lng),
        },
      },
    });
    for (let t = now; t < end; t += plan.stayMinutes * MINUTE)
      track.push([t, lat + (random() - 0.5) * 2e-4, lng + (random() - 0.5) * 2e-4, offset]);
    now = end;
  };
  const go = (to, type, name = `${here}-${to}`) => {
    const isFlight = type === 'FLYING';
    const [from, end] = [PLACES[here], PLACES[to]];
    const line = isFlight ? [from, end] : [from, ...routeOf(here, to, name), end];
    const travelled = [0];
    for (let i = 1; i < line.length; i++)
      travelled.push(travelled[i - 1] + distanceKm(line[i - 1], line[i]));
    const km = travelled.at(-1);
    const [slow, fast = slow] = KMH[type];
    const hours = km / (km > 60 ? fast : slow);
    const arrival = now + Math.max(4, Math.round(hours * 60) + (isFlight ? 25 : 2)) * MINUTE;
    // Phones record no points in flight, so the app has to estimate that route.
    for (let i = 1; !isFlight && i < line.length; i++) {
      const [before, after] = [travelled[i - 1], travelled[i]].map(
        (done) => now + ((arrival - now) * done) / km,
      );
      const steps = Math.max(1, Math.ceil((after - before) / MAX_PAUSE));
      for (let k = 1; k <= steps; k++) {
        const [lat, lng] = [0, 1].map(
          (n) => line[i - 1][n] + ((line[i][n] - line[i - 1][n]) * k) / steps,
        );
        track.push([before + ((after - before) * k) / steps, lat, lng, from[2]]);
      }
    }
    segments.push({
      ...span(now, arrival, from[2]),
      activity: {
        start: wrap(from[0], from[1]),
        end: wrap(end[0], end[1]),
        distanceMeters: number(Math.round(km * 1000)),
        probability: number(0.9),
        topCandidate: {
          type: isIos ? type.toLowerCase().replaceAll('_', ' ') : type,
          probability: number(0.8),
        },
      },
    });
    now = arrival;
    here = to;
  };
  /** Moves without a record, as when the phone was off. Real exports have such gaps too. */
  const appear = (at) => {
    now += 40 * MINUTE;
    here = at;
  };
  /** Leaves out everything up to that time, as when Timeline was off for months. */
  const skipUntil = (day, hour) => {
    now = origin + (day * 24 + hour) * 60 * MINUTE;
  };
  plan.record({ stayUntil, go, appear, skipUntil, random });

  const blocks = [];
  const width = 120 * MINUTE;
  for (const [time, lat, lng, offset] of track) {
    const start = Math.floor(time / width) * width;
    if (blocks.at(-1)?.start !== start) blocks.push({ start, offset, points: [] });
    blocks.at(-1).points.push(
      isIos
        ? {
            point: at(lat, lng),
            durationMinutesOffsetFromStartTime: String(Math.round((time - start) / MINUTE)),
          }
        : { point: at(lat, lng), time: stamp(time, offset) },
    );
  }
  const paths = blocks.map(({ start, offset, points }) => ({
    startTime: stamp(start, offset),
    endTime: stamp(start + width, offset),
    timelinePath: points,
  }));
  if (isIos) return [...segments, ...paths];
  return [...segments, ...paths].sort((a, b) => Date.parse(a.startTime) - Date.parse(b.startTime));
}

await mkdir(dirname(out), { recursive: true });
const file = createWriteStream(out);
let bytes = 0;
const write = async (text) => {
  bytes += Buffer.byteLength(text);
  if (!file.write(text)) await new Promise((resolve) => file.once('drain', resolve));
};
await write(isIos ? '[' : '{"semanticSegments":[');
const indent = Number(options.mb) > 0 ? 2 : 0;
const cycle = plan.days * 24 * 60 * MINUTE;
let count = 0;
// Large files repeat the cycle backwards in time so that they always end on the same day.
const cycles = [];
let size = 0;
do {
  const text = buildCycle(Date.parse(plan.start) - cycles.length * cycle)
    .map((segment) => (count++, JSON.stringify(segment, null, indent)))
    .join(',\n');
  size += Buffer.byteLength(text);
  cycles.push(text);
} while (size < Number(options.mb) * 1e6);
await write(cycles.reverse().join(',\n'));
await write(isIos ? ']' : '],"rawSignals":[],"userLocationProfile":{}}');
await new Promise((resolve) => file.end(resolve));
console.log(out, `${(bytes / 1e6).toFixed(1)} MB`, `${count} segments`);

// Writes synthetic Timeline exports. No real location history is involved. The routes follow real
// roads, rails, and ferry lines from sample-routes.json, which build-sample-routes.mjs makes.
//   node scripts/build-sample.mjs                                   public/sample/Timeline.json
//   node scripts/build-sample.mjs --out FILE --format ios           the same trips as an iOS export
//   node scripts/build-sample.mjs --out FILE --mb 100               a large file for load tests
import { createWriteStream } from 'node:fs';
import { mkdir, readFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { parseArgs } from 'node:util';
import { PLACES } from './sample-places.mjs';

const { values: options } = parseArgs({
  options: {
    out: { type: 'string', default: 'public/sample/Timeline.json' },
    format: { type: 'string', default: 'android' },
    mb: { type: 'string', default: '0' },
  },
});
const isIos = options.format === 'ios';
const MINUTE = 60_000;
const DAYS = 182;
const routes = JSON.parse(await readFile(new URL('sample-routes.json', import.meta.url), 'utf8'));

let seed = 20240401;
function random() {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Trips away from home by their first day, a Monday being day 0: day, hour, minute, place, mode. */
const JOURNEYS = {
  24: [
    [24, 19, 30, 'bkk', 'IN_PASSENGER_VEHICLE'],
    [24, 23, 10, 'icn', 'FLYING'],
    [25, 8, 0, 'seoulStation', 'IN_TRAIN'],
    [25, 9, 30, 'seoul', 'WALKING'],
    [25, 14, 0, 'bukchon', 'WALKING'],
    [25, 17, 0, 'seoul', 'WALKING'],
    [26, 11, 0, 'gangnam', 'IN_SUBWAY'],
    [26, 20, 0, 'seoul', 'IN_SUBWAY'],
    [27, 9, 0, 'seoulStation', 'WALKING'],
    [27, 10, 0, 'busan', 'IN_TRAIN'],
    [27, 13, 30, 'haeundae', 'IN_BUS'],
    [29, 9, 0, 'pus', 'IN_PASSENGER_VEHICLE'],
    [29, 12, 0, 'bkk', 'FLYING'],
    [29, 18, 0, 'home', 'IN_PASSENGER_VEHICLE'],
  ],
  78: [
    [78, 19, 30, 'bkk', 'IN_PASSENGER_VEHICLE'],
    [78, 23, 0, 'nrt', 'FLYING'],
    [79, 9, 0, 'shibuya', 'IN_TRAIN'],
    [80, 10, 0, 'asakusa', 'IN_SUBWAY'],
    [80, 15, 0, 'shibuya', 'IN_SUBWAY'],
    [81, 9, 0, 'hakone', 'IN_BUS'],
    [82, 11, 0, 'odawara', 'IN_BUS'],
    [82, 12, 0, 'kyoto', 'IN_TRAIN'],
    [84, 9, 0, 'nara', 'IN_TRAIN'],
    [84, 16, 0, 'kyoto', 'IN_TRAIN'],
    [86, 8, 0, 'kix', 'IN_BUS'],
    [86, 11, 30, 'bkk', 'FLYING'],
    [86, 18, 0, 'home', 'IN_PASSENGER_VEHICLE'],
  ],
  113: [
    [113, 21, 0, 'bkk', 'IN_PASSENGER_VEHICLE'],
    [114, 0, 30, 'lhr', 'FLYING'],
    [114, 9, 0, 'london', 'IN_SUBWAY'],
    [115, 9, 30, 'westminster', 'WALKING'],
    [115, 12, 0, 'towerBridge', 'WALKING'],
    [115, 16, 0, 'london', 'IN_BUS'],
    [116, 9, 0, 'oxford', 'IN_BUS'],
    [116, 17, 0, 'london', 'IN_BUS'],
    [117, 9, 30, 'kingsCross', 'WALKING'],
    [117, 10, 30, 'edinburgh', 'IN_TRAIN'],
    [118, 10, 0, 'edinburghCastle', 'WALKING'],
    [118, 14, 0, 'edinburgh', 'WALKING'],
    [120, 8, 0, 'edi', 'IN_TRAM'],
    [120, 11, 0, 'lhr', 'FLYING'],
    [120, 16, 0, 'bkk', 'FLYING'],
    [121, 12, 0, 'home', 'IN_PASSENGER_VEHICLE'],
  ],
  136: [
    [136, 7, 0, 'bkk', 'IN_PASSENGER_VEHICLE'],
    [136, 10, 0, 'icn', 'FLYING'],
    [136, 20, 0, 'sfo', 'FLYING'],
    [136, 16, 0, 'sanFrancisco', 'IN_PASSENGER_VEHICLE'],
    [137, 9, 30, 'sausalito', 'CYCLING'],
    [137, 14, 0, 'sfFerry', 'IN_FERRY'],
    [137, 16, 0, 'sanFrancisco', 'WALKING'],
    [138, 9, 0, 'monterey', 'IN_PASSENGER_VEHICLE'],
    [139, 8, 0, 'losAngeles', 'IN_PASSENGER_VEHICLE'],
    [140, 14, 0, 'santaMonica', 'IN_PASSENGER_VEHICLE'],
    [140, 20, 0, 'losAngeles', 'IN_PASSENGER_VEHICLE'],
    [141, 9, 0, 'lasVegas', 'IN_PASSENGER_VEHICLE'],
    [142, 8, 0, 'grandCanyon', 'IN_PASSENGER_VEHICLE'],
    [143, 11, 0, 'lasVegas', 'IN_PASSENGER_VEHICLE'],
    [144, 8, 0, 'las', 'IN_PASSENGER_VEHICLE'],
    [144, 10, 30, 'jfk', 'FLYING'],
    [144, 19, 30, 'newYork', 'IN_PASSENGER_VEHICLE'],
    [145, 10, 0, 'centralPark', 'WALKING'],
    [145, 14, 0, 'newYork', 'WALKING'],
    [146, 11, 0, 'brooklynBridge', 'IN_PASSENGER_VEHICLE'],
    [146, 16, 0, 'newYork', 'IN_PASSENGER_VEHICLE'],
    [148, 9, 0, 'jfk', 'IN_PASSENGER_VEHICLE'],
    [148, 13, 0, 'icn', 'FLYING'],
    [149, 19, 0, 'bkk', 'FLYING'],
    [150, 0, 30, 'home', 'IN_PASSENGER_VEHICLE'],
  ],
  159: [
    [159, 8, 0, 'rayong', 'IN_PASSENGER_VEHICLE'],
    [159, 13, 0, 'maePhim', 'IN_PASSENGER_VEHICLE'],
    [160, 11, 0, 'rayong', 'IN_PASSENGER_VEHICLE'],
    [160, 13, 30, 'home', 'IN_PASSENGER_VEHICLE'],
  ],
  163: [
    [163, 7, 0, 'nakhonSawan', 'IN_PASSENGER_VEHICLE'],
    [163, 11, 30, 'chiangMai', 'IN_PASSENGER_VEHICLE'],
    [164, 9, 0, 'doiSuthep', 'MOTORCYCLING'],
    [164, 13, 0, 'chiangMai', 'MOTORCYCLING'],
    [166, 9, 0, 'phitsanulok', 'IN_PASSENGER_VEHICLE'],
    [167, 10, 0, 'home', 'IN_PASSENGER_VEHICLE'],
  ],
  170: [
    [170, 8, 0, 'chumphon', 'IN_PASSENGER_VEHICLE'],
    [171, 9, 0, 'phuket', 'IN_PASSENGER_VEHICLE'],
    [172, 7, 30, 'rassada', 'IN_BUS'],
    [172, 8, 30, 'phiPhi', 'IN_FERRY'],
    [173, 14, 0, 'rassada', 'IN_FERRY'],
    [173, 16, 0, 'phuket', 'IN_BUS'],
    [173, 17, 0, 'phromthep', 'MOTORCYCLING'],
    [173, 19, 30, 'phuket', 'MOTORCYCLING'],
    [174, 9, 0, 'chumphon', 'IN_PASSENGER_VEHICLE'],
    [175, 9, 0, 'home', 'IN_PASSENGER_VEHICLE'],
  ],
};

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

/** The segments of one cycle that starts at `origin`, a Monday. */
function buildCycle(origin) {
  const segments = [];
  const track = [];
  let now = origin;
  let here = 'home';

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
    for (let t = now; t < end; t += 60 * MINUTE)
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
  /** The eyes, the nose, and the mouth of the bear. A recorded way there would cross the face. */
  const draw = (part, type, end = part) => {
    appear(part);
    go(end, type, part);
    appear('home');
  };

  // These four run along the outline of the bear.
  const modes = ['MOTORCYCLING', 'IN_BUS', 'IN_PASSENGER_VEHICLE', 'CYCLING'];
  const workday = (day) => {
    const mode = modes[Math.floor(random() * modes.length)];
    stayUntil(day, 8, 0);
    go('work', mode);
    stayUntil(day, 12, 10);
    go('lunch', 'WALKING');
    stayUntil(day, 13, 0);
    go('work', 'WALKING');
    stayUntil(day, 18, 10);
    if (random() < 0.4) {
      go('gym', mode);
      stayUntil(day, 20, 0);
    }
    go('home', mode);
  };
  /** One of six days off, each a part of the bear or a trip that stays out of it. */
  const dayOff = [
    (day) => {
      stayUntil(day, 6, 30);
      go('home', 'CYCLING', 'outline');
    },
    (day) => {
      stayUntil(day, 6, 30);
      draw('leftEye', 'RUNNING');
      stayUntil(day, 16, 30);
      draw('rightEye', 'RUNNING');
    },
    (day) => {
      stayUntil(day, 9, 0);
      go('cafe', 'CYCLING');
      stayUntil(day, 13, 0);
      go('home', 'CYCLING');
    },
    (day) => {
      stayUntil(day, 6, 30);
      draw('nose', 'RUNNING');
      stayUntil(day, 16, 30);
      draw('mouth', 'WALKING', 'mouthEnd');
    },
    (day) => {
      stayUntil(day, 9, 0);
      go('mrt', 'MOTORCYCLING');
      go('watPho', 'IN_SUBWAY');
      stayUntil(day, 13, 0);
      go('sathorn', 'IN_FERRY');
      stayUntil(day, 17, 0);
      go('home', 'IN_BUS');
    },
    () => {},
  ];

  for (let day = 0; day < DAYS; day++) {
    if (JOURNEYS[day]) {
      for (const [on, hour, minute, to, type] of JOURNEYS[day]) {
        stayUntil(on, hour, minute);
        go(to, type);
        day = on;
      }
    } else if (day % 7 >= 5) {
      dayOff[(Math.floor(day / 7) % 3) * 2 + (day % 7) - 5](day);
    } else {
      workday(day);
    }
  }
  stayUntil(DAYS, 0);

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

await mkdir(dirname(options.out), { recursive: true });
const file = createWriteStream(options.out);
let bytes = 0;
const write = async (text) => {
  bytes += Buffer.byteLength(text);
  if (!file.write(text)) await new Promise((resolve) => file.once('drain', resolve));
};
await write(isIos ? '[' : '{"semanticSegments":[');
const indent = Number(options.mb) > 0 ? 2 : 0;
const cycle = DAYS * 24 * 60 * MINUTE;
let count = 0;
// Large files repeat the cycle backwards in time so that they always end on the same day.
const cycles = [];
let size = 0;
do {
  const text = buildCycle(Date.parse('2026-01-05T00:00:00+07:00') - cycles.length * cycle)
    .map((segment) => (count++, JSON.stringify(segment, null, indent)))
    .join(',\n');
  size += Buffer.byteLength(text);
  cycles.push(text);
} while (size < Number(options.mb) * 1e6);
await write(cycles.reverse().join(',\n'));
await write(isIos ? ']' : '],"rawSignals":[],"userLocationProfile":{}}');
await new Promise((resolve) => file.end(resolve));
console.log(options.out, `${(bytes / 1e6).toFixed(1)} MB`, `${count} segments`);

// Writes synthetic Timeline exports. No real location history is involved.
//   node scripts/build-sample.mjs                                   public/sample/Timeline.json
//   node scripts/build-sample.mjs --out FILE --format ios           the same trips as an iOS export
//   node scripts/build-sample.mjs --out FILE --mb 100               a large file for load tests
import { createWriteStream } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { parseArgs } from 'node:util';

const { values: options } = parseArgs({
  options: {
    out: { type: 'string', default: 'public/sample/Timeline.json' },
    format: { type: 'string', default: 'android' },
    mb: { type: 'string', default: '0' },
  },
});
const isIos = options.format === 'ios';
const MINUTE = 60_000;

let seed = 20240401;
function random() {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const P = {
  home: ['sample-home', 13.7367, 100.5608, 'INFERRED_HOME', 420],
  work: ['sample-work', 13.7246, 100.5293, 'INFERRED_WORK', 420],
  cafe: ['sample-cafe', 13.7305, 100.5697, 'UNKNOWN', 420],
  park: ['sample-park', 13.7307, 100.5418, 'UNKNOWN', 420],
  gym: ['sample-gym', 13.7449, 100.5344, 'UNKNOWN', 420],
  ayutthaya: ['sample-ayutthaya', 14.3532, 100.5689, 'UNKNOWN', 420],
  bkk: ['sample-bkk', 13.69, 100.7501, 'UNKNOWN', 420],
  hkt: ['sample-hkt', 8.1132, 98.3169, 'UNKNOWN', 420],
  phuket: ['sample-phuket', 7.8843, 98.3923, 'UNKNOWN', 420],
  phiphi: ['sample-phiphi', 7.7407, 98.7784, 'UNKNOWN', 420],
  nrt: ['sample-nrt', 35.772, 140.3929, 'UNKNOWN', 540],
  tokyo: ['sample-tokyo', 35.6938, 139.7034, 'UNKNOWN', 540],
  asakusa: ['sample-asakusa', 35.7148, 139.7967, 'UNKNOWN', 540],
  hakone: ['sample-hakone', 35.2324, 139.1069, 'UNKNOWN', 540],
  kyoto: ['sample-kyoto', 35.0116, 135.7681, 'UNKNOWN', 540],
  nara: ['sample-nara', 34.6851, 135.8048, 'UNKNOWN', 540],
  kix: ['sample-kix', 34.432, 135.2304, 'UNKNOWN', 540],
};
const KMH = {
  WALKING: 4.5,
  RUNNING: 10,
  CYCLING: 16,
  MOTORCYCLING: 32,
  IN_PASSENGER_VEHICLE: 45,
  IN_BUS: 30,
  IN_TRAIN: 140,
  IN_SUBWAY: 33,
  IN_FERRY: 35,
  FLYING: 760,
};

function distanceKm([, lat1, lng1], [, lat2, lng2]) {
  const r = Math.PI / 180;
  const h =
    Math.sin(((lat2 - lat1) * r) / 2) ** 2 +
    Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(((lng2 - lng1) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

const pad = (n, w = 2) => String(n).padStart(w, '0');
function stamp(time, offset) {
  const d = new Date(time + offset * MINUTE);
  const zone = `+${pad(Math.floor(offset / 60))}:${pad(offset % 60)}`;
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}.000${zone}`;
}
const at = (lat, lng) =>
  isIos ? `geo:${lat.toFixed(6)},${lng.toFixed(6)}` : `${lat.toFixed(7)}°, ${lng.toFixed(7)}°`;
const wrap = (lat, lng) => (isIos ? at(lat, lng) : { latLng: at(lat, lng) });
const number = (n) => (isIos ? n.toFixed(6) : n);

/** Yields the segments of one 42 day cycle that starts at `origin`. */
function buildCycle(origin) {
  const segments = [];
  const track = [];
  let now = origin;
  let place = P.home;

  const span = (start, end, offset) => ({
    startTime: stamp(start, offset),
    endTime: stamp(end, offset),
    ...(isIos
      ? {}
      : { startTimeTimezoneUtcOffsetMinutes: offset, endTimeTimezoneUtcOffsetMinutes: offset }),
  });
  const stayUntil = (day, hour, minute = 0) => {
    const [id, lat, lng, kind, offset] = place;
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
          [isIos ? 'placeID' : 'placeId']: id,
          semanticType: type,
          probability: number(0.7),
          placeLocation: wrap(lat, lng),
        },
      },
    });
    for (let t = now; t < end; t += 25 * MINUTE)
      track.push([t, lat + (random() - 0.5) * 2e-4, lng + (random() - 0.5) * 2e-4, offset]);
    now = end;
  };
  const go = (to, type) => {
    const km = distanceKm(place, to) * (type === 'FLYING' ? 1 : 1.25);
    const minutes = Math.max(4, Math.round((km / KMH[type]) * 60) + (type === 'FLYING' ? 25 : 2));
    const end = now + minutes * MINUTE;
    // Phones record no points in flight, so the app has to estimate that route.
    if (type !== 'FLYING') {
      const count = Math.max(3, Math.min(160, Math.round(km / (km > 60 ? 4 : 0.35))));
      const bend = (random() - 0.5) * 0.35;
      const wobble = random() * 6;
      const [dLat, dLng] = [to[1] - place[1], to[2] - place[2]];
      for (let i = 1; i < count; i++) {
        const f = i / count;
        const side =
          Math.sin(Math.PI * f) * bend + Math.sin(f * 19 + wobble) * Math.sin(Math.PI * f) * 0.035;
        const minute = Math.round((minutes * f * MINUTE) / MINUTE) * MINUTE;
        track.push([
          now + minute,
          place[1] + dLat * f - dLng * side,
          place[2] + dLng * f + dLat * side,
          place[4],
        ]);
      }
    }
    segments.push({
      ...span(now, end, place[4]),
      activity: {
        start: wrap(place[1], place[2]),
        end: wrap(to[1], to[2]),
        distanceMeters: number(Math.round(km * 1000)),
        probability: number(0.9),
        topCandidate: {
          type: isIos ? type.toLowerCase().replaceAll('_', ' ') : type,
          probability: number(0.8),
        },
      },
    });
    now = end;
    place = to;
  };

  const modes = [
    'IN_SUBWAY',
    'IN_SUBWAY',
    'MOTORCYCLING',
    'IN_BUS',
    'IN_PASSENGER_VEHICLE',
    'CYCLING',
  ];
  const workday = (day) => {
    const mode = modes[Math.floor(random() * modes.length)];
    stayUntil(day, 8, 20);
    go(P.work, mode);
    stayUntil(day, 12, 10);
    go(P.park, 'WALKING');
    stayUntil(day, 13, 0);
    go(P.work, 'WALKING');
    stayUntil(day, 18, 10);
    if (random() < 0.4) {
      go(P.gym, 'WALKING');
      stayUntil(day, 19, 40);
    }
    go(P.home, mode);
  };
  const weekend = (day) => {
    stayUntil(day, 7, 10);
    go(P.park, 'RUNNING');
    stayUntil(day, 8, 30);
    go(P.home, 'WALKING');
    stayUntil(day, 11, 0);
    go(P.cafe, 'CYCLING');
    stayUntil(day, 15, 0);
    go(P.home, 'CYCLING');
  };

  for (let day = 0; day < 42; day++) {
    if (day === 6) {
      stayUntil(day, 7, 30);
      go(P.ayutthaya, 'IN_TRAIN');
      stayUntil(day, 16, 0);
      go(P.home, 'IN_PASSENGER_VEHICLE');
    } else if (day === 12) {
      stayUntil(day, 6, 30);
      go(P.bkk, 'IN_PASSENGER_VEHICLE');
      stayUntil(day, 9, 0);
      go(P.hkt, 'FLYING');
      stayUntil(day, 11, 0);
      go(P.phuket, 'IN_PASSENGER_VEHICLE');
      stayUntil(13, 8, 30);
      go(P.phiphi, 'IN_FERRY');
      stayUntil(14, 14, 0);
      go(P.phuket, 'IN_FERRY');
      stayUntil(15, 10, 0);
      go(P.hkt, 'IN_BUS');
      stayUntil(15, 13, 0);
      go(P.bkk, 'FLYING');
      stayUntil(15, 15, 30);
      go(P.home, 'IN_TRAIN');
      day = 15;
    } else if (day === 27) {
      stayUntil(day, 19, 30);
      go(P.bkk, 'IN_PASSENGER_VEHICLE');
      stayUntil(day, 23, 0);
      go(P.nrt, 'FLYING');
      stayUntil(28, 9, 0);
      go(P.tokyo, 'IN_TRAIN');
      stayUntil(29, 10, 0);
      go(P.asakusa, 'IN_SUBWAY');
      stayUntil(29, 14, 0);
      go(P.tokyo, 'IN_SUBWAY');
      stayUntil(30, 9, 0);
      go(P.hakone, 'IN_BUS');
      stayUntil(31, 11, 0);
      go(P.kyoto, 'IN_TRAIN');
      stayUntil(33, 9, 0);
      go(P.nara, 'IN_TRAIN');
      stayUntil(33, 16, 0);
      go(P.kyoto, 'IN_TRAIN');
      stayUntil(35, 8, 0);
      go(P.kix, 'IN_BUS');
      stayUntil(35, 11, 30);
      go(P.bkk, 'FLYING');
      stayUntil(35, 18, 0);
      go(P.home, 'IN_TRAIN');
      day = 35;
    } else if (day % 7 >= 5) weekend(day);
    else workday(day);
  }
  stayUntil(42, 0);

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
const cycle = 42 * 24 * 60 * MINUTE;
let count = 0;
// Large files repeat the cycle backwards in time so that they always end on the same day.
const cycles = [];
let size = 0;
do {
  const text = buildCycle(Date.parse('2025-03-03T00:00:00+07:00') - cycles.length * cycle)
    .map((segment) => (count++, JSON.stringify(segment, null, indent)))
    .join(',\n');
  size += Buffer.byteLength(text);
  cycles.push(text);
} while (size < Number(options.mb) * 1e6);
await write(cycles.reverse().join(',\n'));
await write(isIos ? ']' : '],"rawSignals":[],"userLocationProfile":{}}');
await new Promise((resolve) => file.end(resolve));
console.log(options.out, `${(bytes / 1e6).toFixed(1)} MB`, `${count} segments`);

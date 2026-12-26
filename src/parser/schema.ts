import { z } from 'zod';
import type { LatLng, PlaceKind, TransportMode } from '@/domain/types';

// The Content Security Policy blocks eval, which Zod would otherwise use to compile schemas.
z.config({ jitless: true });

const COORDINATE = /^\s*(?:geo:)?\s*(-?\d+(?:\.\d+)?)°?\s*,\s*(-?\d+(?:\.\d+)?)°?/;

const coordinateText = z.string().transform((text, ctx): LatLng => {
  const match = COORDINATE.exec(text);
  const lat = match ? Number(match[1]) : NaN;
  const lng = match ? Number(match[2]) : NaN;
  if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) {
    ctx.addIssue({ code: 'custom', message: 'Not a coordinate' });
    return z.NEVER;
  }
  return { lat, lng };
});

/** Android wraps coordinates in an object. iOS writes the text directly. */
const coordinate = z.union([
  coordinateText,
  z.object({ latLng: coordinateText }).transform((value) => value.latLng),
]);

const timestamp = z.string().transform((text, ctx) => {
  const time = Date.parse(text);
  if (Number.isNaN(time)) {
    ctx.addIssue({ code: 'custom', message: 'Not a timestamp' });
    return z.NEVER;
  }
  const zone = /([+-])(\d{2}):?(\d{2})$/.exec(text);
  const minutes = zone ? Number(zone[2]) * 60 + Number(zone[3]) : 0;
  return { time, offset: zone?.[1] === '-' ? -minutes : minutes };
});

/** iOS writes every number as text. */
const numeric = z.union([z.number(), z.string().trim().min(1).transform(Number)]).pipe(z.number());

const MODES: Record<string, TransportMode> = {
  WALKING: 'walking',
  ON_FOOT: 'walking',
  RUNNING: 'running',
  CYCLING: 'cycling',
  MOTORCYCLING: 'motorcycle',
  IN_PASSENGER_VEHICLE: 'car',
  IN_VEHICLE: 'car',
  IN_TAXI: 'car',
  IN_BUS: 'bus',
  IN_TRAIN: 'train',
  IN_SUBWAY: 'subway',
  IN_TRAM: 'tram',
  IN_FERRY: 'ferry',
  FLYING: 'flight',
};

const typeName = z.string().transform((text) =>
  text
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_'),
);

const transportMode = typeName.transform((name): TransportMode => MODES[name] ?? 'other');

const placeKind = typeName.transform((name): PlaceKind => {
  if (name === 'HOME' || name === 'INFERRED_HOME') return 'home';
  if (name === 'WORK' || name === 'INFERRED_WORK') return 'work';
  return 'other';
});

export const spanSchema = z
  .object({
    startTime: timestamp,
    endTime: timestamp,
    startTimeTimezoneUtcOffsetMinutes: numeric.optional(),
  })
  .refine((span) => span.endTime.time >= span.startTime.time);

export const visitSchema = z.object({
  hierarchyLevel: numeric.default(0),
  topCandidate: z.object({
    placeId: z.string().optional(),
    placeID: z.string().optional(),
    semanticType: placeKind.default('other'),
    placeLocation: coordinate,
  }),
});

export const activitySchema = z.object({
  start: coordinate,
  end: coordinate,
  distanceMeters: numeric.pipe(z.number().min(0)).default(0),
  topCandidate: z.object({ type: transportMode.default('other') }).default({ type: 'other' }),
});

export const pointSchema = z
  .object({
    point: coordinateText,
    time: timestamp.optional(),
    durationMinutesOffsetFromStartTime: numeric.optional(),
  })
  .refine(
    (point) => point.time !== undefined || point.durationMinutesOffsetFromStartTime !== undefined,
  );

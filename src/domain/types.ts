export type EpochMs = number;
export type LatLng = { lat: number; lng: number };

export const TRANSPORT_MODES = [
  'walking',
  'running',
  'cycling',
  'motorcycle',
  'car',
  'bus',
  'train',
  'subway',
  'tram',
  'ferry',
  'flight',
  'other',
] as const;
export type TransportMode = (typeof TRANSPORT_MODES)[number];

export type TimelineSource = 'android' | 'ios';

export type Dataset = {
  /** Hash of the sorted record ids, so the same content always gets the same id. */
  id: string;
  fileName: string;
  source: TimelineSource;
  importedAt: EpochMs;
  start: EpochMs;
  end: EpochMs;
  counts: { visits: number; activities: number; points: number; skipped: number };
  /** Where files differ, the highest one counts. Missing means 0. */
  priority?: number;
  /** Local days on which this file counts before all others. No two files share a day. */
  days?: DayRange[];
  /** The user looks at this file alone. At most one file has it. Without it, all files count. */
  isOnly?: boolean;
};

export type RecordBase = {
  /** Derived from the content of the record. */
  id: string;
  datasetIds: string[];
  start: EpochMs;
  end: EpochMs;
};

export type PlaceKind = 'home' | 'work' | 'other';

export type Visit = RecordBase & {
  at: LatLng;
  /** Google place id, or rounded coordinates when the file has no id. */
  placeKey: string;
  kind: PlaceKind;
  /** 0 is a normal visit. Higher levels sit inside a level 0 visit. */
  level: number;
  utcOffsetMinutes: number;
  countryCode: string | null;
  nearestCity: string | null;
};

export type Activity = RecordBase & {
  from: LatLng;
  to: LatLng;
  mode: TransportMode;
  distanceMeters: number;
  utcOffsetMinutes: number;
};

export type PathBlock = RecordBase & {
  times: Float64Array;
  lats: Float64Array;
  lngs: Float64Array;
};

export type StretchKind = 'recorded' | 'estimated';

/** A run of points of one kind. `coords` holds lat, lng pairs. */
export type Stretch = { kind: StretchKind; times: Float64Array; coords: Float64Array };

export type Leg = {
  activityId: string;
  mode: TransportMode;
  start: EpochMs;
  end: EpochMs;
  distanceMeters: number;
  utcOffsetMinutes: number;
  stretches: Stretch[];
};

export type Timeline = { visits: Visit[]; activities: Activity[]; pathBlocks: PathBlock[] };

/** Whole local days, counted from 1970-01-01. Both ends are included. */
export type DayRange = { fromDay: number; toDay: number };

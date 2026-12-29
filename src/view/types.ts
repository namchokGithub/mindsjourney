import type { HiddenCircle, HiddenRadiusKm } from '@/domain/hidden-ground';
import type { Overlap } from '@/timeline/find-conflicts';
import type { Cap } from '@/domain/geo';
import type { DayRange, EpochMs, LatLng, PlaceKind, TransportMode } from '@/domain/types';
import type { Statistics } from '@/statistics/compute-statistics';
import type { JourneyDay } from '@/statistics/journey-days';
import type { Schedule } from '@/timeline/build-schedule';
import type { Records } from './find-records';
import type { Progress } from './measure-progress';

/** Straight pieces of routes in scene units, sorted by time. */
export type SegmentSet = {
  /** x, y, z of both ends of each segment. */
  positions: Float32Array;
  /** Distance along the stretch at both ends of each segment. Used for dashes. */
  distances: Float32Array;
  starts: Float64Array;
  ends: Float64Array;
  /** Index into TRANSPORT_MODES. */
  modes: Uint8Array;
  /** Index of the leg that each segment belongs to, in the items of the view. */
  items: Uint32Array;
  /** How many trips in the range use the same road, averaged along the segment. */
  trips: Float32Array;
};

/** The ground that the user has been to, as lines in scene units. A point is a line of length zero. */
export type Explored = {
  /** x, y, z of both ends of each line. */
  positions: Float32Array;
  /** How far the ground is explored around each line, at its start time and at its end time. */
  radiiKm: Float32Array;
  starts: Float64Array;
  ends: Float64Array;
  km2: number;
};

type ItemBase = {
  start: EpochMs;
  end: EpochMs;
  utcOffsetMinutes: number;
  /** The area that the camera must show. */
  cap: Cap;
};

/** `placeKey` is null when the timeline has no visit at this end of the trip. */
export type LegEnd = { at: LatLng; placeKey: string | null };

export type JourneyItem =
  | (ItemBase & { kind: 'visit'; placeKey: string; isHidden?: boolean })
  | (ItemBase & {
      kind: 'leg';
      mode: TransportMode;
      distanceMeters: number;
      from: LegEnd;
      to: LegEnd;
    });

export type PlaceSummary = {
  placeKey: string;
  at: LatLng;
  kind: PlaceKind;
  countryCode: string | null;
  nearestCity: string | null;
  visits: number;
  milliseconds: number;
  firstVisit: number;
  /** Not on the map. `at` is then the middle of the hidden circle and not the place. */
  isHidden?: boolean;
};

/** The part of a place that decides its name. */
export type NameablePlace = Pick<
  PlaceSummary,
  'placeKey' | 'at' | 'kind' | 'countryCode' | 'nearestCity'
>;

/** Trips between two places, in both directions together. */
export type Flow = { from: PlaceSummary; to: PlaceSummary; trips: number };

/** Everything that the UI needs for one date range. */
export type JourneyView = {
  range: DayRange;
  recorded: SegmentSet;
  estimated: SegmentSet;
  /** The highest `trips` value of all segments. */
  maxTrips: number;
  schedule: Schedule;
  items: JourneyItem[];
  /** Sorted by first visit. */
  places: PlaceSummary[];
  /** The longest time spent at one place that shows on the map. */
  maxPlaceMilliseconds: number;
  explored: Explored;
  /** The most frequent pairs of places, sorted by trips. */
  flows: Flow[];
  statistics: Statistics;
  bounds: Cap | null;
  /** The ground around home and work is cut out of everything above. */
  isHiding: boolean;
  /**
   * The circles around home and work of all files, also when the range or the shown
   * file has no visit there. Known also while nothing is hidden, because a link always hides them.
   */
  hiddenCircles: HiddenCircle[];
};

/** Whether home and work are hidden. `salt` decides where the hidden circles lie. */
export type HidingChoice = { isOn: boolean; salt: string; radiusKm: HiddenRadiusKm };

export type ViewRequest = {
  kind: 'view';
  id: number;
  /** Read the database again. Set after the files changed. */
  reload: boolean;
  /** Null selects the last 30 days of data. */
  range: DayRange | null;
  hiddenModes: TransportMode[];
  hiding: HidingChoice;
};

export type ViewResponse = {
  kind: 'view';
  id: number;
  /** First and last local day with data, or null when the database is empty. */
  extent: DayRange | null;
  view: JourneyView | null;
};

/** Asks how much of the explored ground is new. Apart from the view, because it takes longer. */
export type NewGroundRequest = {
  kind: 'newGround';
  id: number;
  range: DayRange;
  hiddenModes: TransportMode[];
};

/** `km2` is null when there is no data before the date range. */
export type NewGroundResponse = { kind: 'newGround'; id: number; km2: number | null };

/** Asks for every day of the whole timeline. */
export type DaysRequest = { kind: 'days'; id: number };

export type DaysResponse = { kind: 'days'; id: number; days: JourneyDay[] };

/** Asks how much of the world has a visit. `regions` is the map pack with their borders. */
export type ProgressRequest = { kind: 'progress'; id: number; regions: Blob };

export type ProgressResponse = { kind: 'progress'; id: number; progress: Progress };

/** Asks for the records of the whole timeline. */
export type RecordsRequest = { kind: 'records'; id: number; hiding: HidingChoice };

export type RecordsResponse = { kind: 'records'; id: number; records: Records };

/** Asks for the totals of some date ranges, without a new view. */
export type TotalsRequest = { kind: 'totals'; id: number; ranges: DayRange[] };

export type TotalsResponse = {
  kind: 'totals';
  id: number;
  ranges: DayRange[];
  totals: Statistics[];
};

/** Asks which stored files say something else about the same days. */
export type OverlapsRequest = { kind: 'overlaps'; id: number };
export type OverlapsResponse = { kind: 'overlaps'; id: number; overlaps: Overlap[] };

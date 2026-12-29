import type { Overlap } from '@/timeline/find-conflicts';
import { create } from 'zustand';
import { DEFAULT_RANGE_DAYS, clipRanges, joinRanges, lastDays } from '@/domain/day-ranges';
import type { DayRange, TransportMode } from '@/domain/types';
import { DEFAULT_HIDDEN_RADIUS_KM, type HiddenRadiusKm } from '@/domain/hidden-ground';
import { sendPlayback } from '@/playback/store';
import { durationOf } from '@/timeline/build-schedule';
import type { Statistics } from '@/statistics/compute-statistics';
import type { JourneyDay } from '@/statistics/journey-days';
import { readHiding, readRadiusKm, readSalt, saveHiding, saveRadiusKm } from './saved-hiding';
import { readSavedRange, saveRange } from './saved-range';
import type { Records } from './find-records';
import type { Progress } from './measure-progress';
import type {
  DaysRequest,
  DaysResponse,
  JourneyView,
  NewGroundRequest,
  NewGroundResponse,
  OverlapsRequest,
  OverlapsResponse,
  ProgressRequest,
  ProgressResponse,
  HidingChoice,
  RecordsRequest,
  RecordsResponse,
  TotalsRequest,
  TotalsResponse,
  ViewRequest,
  ViewResponse,
} from './types';

/** First and last leg of a trip, as indexes into the items of the view. */
export type TripRange = { first: number; last: number };

/** What the details show instead of the summary. */
export type Selection =
  | { kind: 'place'; placeKey: string }
  | { kind: 'places'; placeKeys: string[] }
  /** `isFromList` leads back to the list of all trips. */
  | { kind: 'trip'; trip: TripRange; isFromList?: boolean }
  | { kind: 'trips' }
  | { kind: 'records' }
  /** The regions of one country, or the whole world. */
  | { kind: 'progress'; countryCode: string | null };

/** The list of all trips, or a trip that the user opened from there. */
export const isInTripList = (selection: Selection | null): boolean =>
  selection?.kind === 'trips' || (selection?.kind === 'trip' && selection.isFromList === true);

type ViewState = {
  /** `empty` means that the database has no records. */
  status: 'loading' | 'empty' | 'ready' | 'failed';
  view: JourneyView | null;
  /** The worker is making a new view. The old one stays until then. */
  isUpdating: boolean;
  extent: DayRange | null;
  /** The chosen dates. They are ahead of the view while the worker makes a new one. */
  range: DayRange | null;
  hiddenModes: TransportMode[];
  /** Home and work do not show on the map. The view follows a moment later. */
  isHiding: boolean;
  /** How far around them. A link uses it also while `isHiding` is off. */
  hiddenRadiusKm: HiddenRadiusKm;
  selection: Selection | null;
  /** The totals that arrived last for the comparison. */
  compared: { ranges: DayRange[]; totals: Statistics[] } | null;
  /** New ground in the view, or null while the worker measures it. */
  newGround: { km2: number | null } | null;
  /** Every day with data, or null until the calendar asks for them. */
  days: JourneyDay[] | null;
  /** The records of the whole timeline, or null until the user asks for them. */
  records: Records | null;
  /** The visited countries and regions, or null until the user asks for them. */
  progress: Progress | null;
  /** Files that say something else about the same days, or null until the menu asks. */
  overlaps: Overlap[] | null;
  /** Goes up when `openRange` is done, also when the date range stays the same. */
  openCount: number;
};

export const useViewStore = create<ViewState>(() => ({
  status: 'loading',
  view: null,
  isUpdating: false,
  extent: null,
  range: null,
  hiddenModes: [],
  isHiding: true,
  hiddenRadiusKm: DEFAULT_HIDDEN_RADIUS_KM,
  selection: null,
  compared: null,
  newGround: null,
  days: null,
  records: null,
  progress: null,
  overlaps: null,
  openCount: 0,
}));

let worker: Worker | null = null;
let latestId = 0;
let latestTotalsId = 0;
let latestNewGroundId = 0;
let latestDaysId = 0;
let latestRecordsId = 0;
let latestProgressId = 0;
let latestOverlapsId = 0;
/** A view of the same journey, so the playback and the selection go on. */
let sameViewId = -1;
/** What `openRange` selects when its view arrives. */
let opening: { id: number; select: (view: JourneyView) => Selection | null } | null = null;

function handleView({ id, view, extent }: ViewResponse) {
  if (id !== latestId) return;
  const { selection, openCount } = useViewStore.getState();
  if (view && id === sameViewId) {
    useViewStore.setState({ view, isUpdating: false });
    return;
  }
  const isOpening = view !== null && opening?.id === id;
  // Places and trips belong to the old view. The list goes on with the new dates.
  let next: Selection | null = null;
  if (view && isInTripList(selection)) next = { kind: 'trips' };
  if (isOpening) next = opening!.select(view);
  opening = null;
  saveRange(view && view.range);
  useViewStore.setState({
    status: view ? 'ready' : 'empty',
    view,
    isUpdating: false,
    extent,
    range: view && view.range,
    selection: next,
    openCount: openCount + Number(isOpening),
  });
  sendPlayback({ type: 'load', duration: view ? durationOf(view.schedule) : 0 });
}

function handleResponse({
  data,
}: MessageEvent<
  | ViewResponse
  | TotalsResponse
  | NewGroundResponse
  | DaysResponse
  | RecordsResponse
  | OverlapsResponse
  | ProgressResponse
>) {
  if (data.kind === 'view') handleView(data);
  else if (data.kind === 'newGround') {
    if (data.id === latestNewGroundId) useViewStore.setState({ newGround: { km2: data.km2 } });
  } else if (data.kind === 'days') {
    if (data.id === latestDaysId) useViewStore.setState({ days: data.days });
  } else if (data.kind === 'records') {
    if (data.id === latestRecordsId) useViewStore.setState({ records: data.records });
  } else if (data.kind === 'overlaps') {
    if (data.id === latestOverlapsId) useViewStore.setState({ overlaps: data.overlaps });
  } else if (data.kind === 'progress') {
    if (data.id === latestProgressId) useViewStore.setState({ progress: data.progress });
  } else if (data.id === latestTotalsId)
    useViewStore.setState({ compared: { ranges: data.ranges, totals: data.totals } });
}

function post(
  message:
    | ViewRequest
    | TotalsRequest
    | NewGroundRequest
    | DaysRequest
    | RecordsRequest
    | OverlapsRequest
    | ProgressRequest,
) {
  if (!worker) {
    worker = new Worker(new URL('./view.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = handleResponse;
    worker.onerror = () => useViewStore.setState({ status: 'failed', isUpdating: false });
  }
  worker.postMessage(message);
}

function hidingChoice(): HidingChoice {
  const { isHiding, hiddenRadiusKm } = useViewStore.getState();
  return { isOn: isHiding, salt: readSalt(), radiusKm: hiddenRadiusKm };
}

function request(message: Pick<ViewRequest, 'reload' | 'range'>) {
  const { hiddenModes } = useViewStore.getState();
  useViewStore.setState({ isUpdating: true, range: message.range });
  post({ kind: 'view', ...message, id: ++latestId, hiddenModes, hiding: hidingChoice() });
}

/** The answer arrives in `compared`. */
export function requestTotals(ranges: DayRange[]) {
  post({ kind: 'totals', id: ++latestTotalsId, ranges });
}

/** The answer arrives in `newGround`. */
export function requestNewGround(range: DayRange) {
  const { hiddenModes } = useViewStore.getState();
  useViewStore.setState({ newGround: null });
  post({ kind: 'newGround', id: ++latestNewGroundId, range, hiddenModes });
}

/** The answer arrives in `records`. */
export function requestRecords() {
  post({ kind: 'records', id: ++latestRecordsId, hiding: hidingChoice() });
}

/** The answer arrives in `progress`. */
export function requestProgress(regions: Blob) {
  post({ kind: 'progress', id: ++latestProgressId, regions });
}

/** The answer arrives in `overlaps`. */
export function requestOverlaps() {
  post({ kind: 'overlaps', id: ++latestOverlapsId });
}

/** The answer arrives in `days`. */
export function requestDays() {
  post({ kind: 'days', id: ++latestDaysId });
}

function reload(range: DayRange | null) {
  // These belong to the old data, also those that are still on their way.
  latestDaysId++;
  latestRecordsId++;
  latestProgressId++;
  useViewStore.setState({ days: null, records: null, progress: null });
  request({ reload: true, range });
}

/** Call when the app starts. Shows the same dates as before a reload of the page. */
export function startView() {
  useViewStore.setState({ isHiding: readHiding(), hiddenRadiusKm: readRadiusKm() });
  reload(readSavedRange());
}

/** Call after a file came or went. Selects the last 30 days of data. */
export function reloadView() {
  latestOverlapsId++;
  useViewStore.setState({ overlaps: null });
  reload(null);
}

/**
 * Call after the user chose another file to look at, or all of them. Selects the last 30 days of data,
 * because all days of a large file take long to draw.
 */
export const reloadFile = () => reload(null);

/**
 * Call after another file counts on some days. The dates stay when they include one of these days.
 * Otherwise nothing would change on the globe, so it goes to the last of them.
 */
export function reloadDays(changed: DayRange[]) {
  const { range } = useViewStore.getState();
  const last = joinRanges(changed).at(-1);
  const isInView = !last || (range && clipRanges(changed, range).length > 0);
  reload(isInView ? range : lastDays(last, DEFAULT_RANGE_DAYS));
}

export function setRange(range: DayRange) {
  request({ reload: false, range });
}

/**
 * Changes the date range and then selects something in it. Shows all transport modes again, because
 * a hidden one could hide just that.
 */
export function openRange(range: DayRange, select: (view: JourneyView) => Selection | null) {
  useViewStore.setState({ hiddenModes: [] });
  request({ reload: false, range });
  opening = { id: latestId, select };
}

export function toggleMode(mode: TransportMode) {
  const { hiddenModes } = useViewStore.getState();
  hideModes(
    hiddenModes.includes(mode)
      ? hiddenModes.filter((hidden) => hidden !== mode)
      : [...hiddenModes, mode],
  );
}

/** Shows all other modes. */
export function hideModes(hiddenModes: TransportMode[]) {
  // Not the range of the view, which is an old one while a new view is on its way.
  const { view, range } = useViewStore.getState();
  useViewStore.setState({ hiddenModes });
  if (view) request({ reload: false, range });
}

/** What the user looks at and the playback stay. */
function changeHiding(change: Partial<Pick<ViewState, 'isHiding' | 'hiddenRadiusKm'>>) {
  const { view, range, isUpdating, selection } = useViewStore.getState();
  // The records hold positions too.
  useViewStore.setState({ ...change, records: null });
  if (selection?.kind === 'records') requestRecords();
  else latestRecordsId++;
  if (!view) return;
  // A view that is on its way can be of other dates.
  const isSame = !isUpdating || latestId === sameViewId;
  request({ reload: false, range });
  if (isSame) sameViewId = latestId;
}

/** Shows or hides home and work. */
export function setHiding(isHiding: boolean) {
  saveHiding(isHiding);
  changeHiding({ isHiding });
}

export function setHiddenRadius(hiddenRadiusKm: HiddenRadiusKm) {
  saveRadiusKm(hiddenRadiusKm);
  changeHiding({ hiddenRadiusKm });
}

export const selectPlace = (placeKey: string) =>
  useViewStore.setState({ selection: { kind: 'place', placeKey } });

/** For places that are too close together to click one of them. */
export const selectPlaces = (placeKeys: string[]) =>
  useViewStore.setState({ selection: { kind: 'places', placeKeys } });

export const selectTrip = ({ first, last }: TripRange) =>
  useViewStore.setState(({ selection }) => ({
    selection: { kind: 'trip', trip: { first, last }, isFromList: isInTripList(selection) },
  }));

/** The trips of the date range. */
export const showTrips = () => useViewStore.setState({ selection: { kind: 'trips' } });

export const showRecords = () => useViewStore.setState({ selection: { kind: 'records' } });

export const showProgress = (countryCode: string | null) =>
  useViewStore.setState({ selection: { kind: 'progress', countryCode } });

export const clearSelection = () => useViewStore.setState({ selection: null });

import { create } from 'zustand';
import type { DayRange, TransportMode } from '@/domain/types';
import { sendPlayback } from '@/playback/store';
import { durationOf } from '@/timeline/build-schedule';
import type { Statistics } from '@/statistics/compute-statistics';
import type { JourneyDay } from '@/statistics/journey-days';
import type { CompareWith } from './compare-ranges';
import type {
  DaysRequest,
  DaysResponse,
  JourneyView,
  NewGroundRequest,
  NewGroundResponse,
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
  | { kind: 'trip'; trip: TripRange }
  | { kind: 'compare'; compareWith: CompareWith };

type ViewState = {
  /** `empty` means that the database has no records. */
  status: 'loading' | 'empty' | 'ready' | 'failed';
  view: JourneyView | null;
  /** The worker is making a new view. The old one stays until then. */
  isUpdating: boolean;
  extent: DayRange | null;
  hiddenModes: TransportMode[];
  selection: Selection | null;
  /** The totals that arrived last for the comparison. */
  compared: { range: DayRange; totals: Statistics } | null;
  /** New ground in the view, or null while the worker measures it. */
  newGround: { km2: number | null } | null;
  /** Every day with data, or null until the calendar asks for them. */
  days: JourneyDay[] | null;
};

export const useViewStore = create<ViewState>(() => ({
  status: 'loading',
  view: null,
  isUpdating: false,
  extent: null,
  hiddenModes: [],
  selection: null,
  compared: null,
  newGround: null,
  days: null,
}));

let worker: Worker | null = null;
let latestId = 0;
let latestTotalsId = 0;
let latestNewGroundId = 0;
let latestDaysId = 0;

function handleView({ id, view, extent }: ViewResponse) {
  if (id !== latestId) return;
  const { selection } = useViewStore.getState();
  useViewStore.setState({
    status: view ? 'ready' : 'empty',
    view,
    isUpdating: false,
    extent,
    // Places and trips belong to the old view. A comparison goes on with the new date range.
    selection: view && selection?.kind === 'compare' ? selection : null,
  });
  sendPlayback({ type: 'load', duration: view ? durationOf(view.schedule) : 0 });
}

function handleResponse({
  data,
}: MessageEvent<ViewResponse | TotalsResponse | NewGroundResponse | DaysResponse>) {
  if (data.kind === 'view') handleView(data);
  else if (data.kind === 'newGround') {
    if (data.id === latestNewGroundId) useViewStore.setState({ newGround: { km2: data.km2 } });
  } else if (data.kind === 'days') {
    if (data.id === latestDaysId) useViewStore.setState({ days: data.days });
  } else if (data.id === latestTotalsId)
    useViewStore.setState({ compared: { range: data.range, totals: data.totals } });
}

function post(message: ViewRequest | TotalsRequest | NewGroundRequest | DaysRequest) {
  if (!worker) {
    worker = new Worker(new URL('./view.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = handleResponse;
    worker.onerror = () => useViewStore.setState({ status: 'failed', isUpdating: false });
  }
  worker.postMessage(message);
}

function request(message: Pick<ViewRequest, 'reload' | 'range'>) {
  const { hiddenModes } = useViewStore.getState();
  useViewStore.setState({ isUpdating: true });
  post({ kind: 'view', ...message, id: ++latestId, hiddenModes });
}

/** The answer arrives in `compared`. */
export function requestTotals(range: DayRange) {
  post({ kind: 'totals', id: ++latestTotalsId, range });
}

/** The answer arrives in `newGround`. */
export function requestNewGround(range: DayRange) {
  const { hiddenModes } = useViewStore.getState();
  useViewStore.setState({ newGround: null });
  post({ kind: 'newGround', id: ++latestNewGroundId, range, hiddenModes });
}

/** The answer arrives in `days`. */
export function requestDays() {
  post({ kind: 'days', id: ++latestDaysId });
}

/** Call after the database changed. Selects the last 30 days of data. */
export function reloadView() {
  // The days belong to the old data, also those that are still on their way.
  latestDaysId++;
  useViewStore.setState({ days: null });
  request({ reload: true, range: null });
}

export function setRange(range: DayRange) {
  request({ reload: false, range });
}

export function toggleMode(mode: TransportMode) {
  const { hiddenModes, view } = useViewStore.getState();
  useViewStore.setState({
    hiddenModes: hiddenModes.includes(mode)
      ? hiddenModes.filter((hidden) => hidden !== mode)
      : [...hiddenModes, mode],
  });
  if (view) request({ reload: false, range: view.range });
}

export const selectPlace = (placeKey: string) =>
  useViewStore.setState({ selection: { kind: 'place', placeKey } });

/** For places that are too close together to click one of them. */
export const selectPlaces = (placeKeys: string[]) =>
  useViewStore.setState({ selection: { kind: 'places', placeKeys } });

export const selectTrip = ({ first, last }: TripRange) =>
  useViewStore.setState({ selection: { kind: 'trip', trip: { first, last } } });

export const compareRange = (compareWith: CompareWith) =>
  useViewStore.setState({ selection: { kind: 'compare', compareWith } });

export const clearSelection = () => useViewStore.setState({ selection: null });

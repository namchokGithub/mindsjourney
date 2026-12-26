import { create } from 'zustand';
import type { DayRange, TransportMode } from '@/domain/types';
import { sendPlayback } from '@/playback/store';
import { durationOf } from '@/timeline/build-schedule';
import type { JourneyView, ViewRequest, ViewResponse } from './types';

type ViewState = {
  /** `empty` means that the database has no records. */
  status: 'loading' | 'empty' | 'ready' | 'failed';
  view: JourneyView | null;
  extent: DayRange | null;
  hiddenModes: TransportMode[];
  selectedPlaceKey: string | null;
};

export const useViewStore = create<ViewState>(() => ({
  status: 'loading',
  view: null,
  extent: null,
  hiddenModes: [],
  selectedPlaceKey: null,
}));

let worker: Worker | null = null;
let latestId = 0;

function handleResponse({ data }: MessageEvent<ViewResponse>) {
  if (data.id !== latestId) return;
  const { view, extent } = data;
  useViewStore.setState({ status: view ? 'ready' : 'empty', view, extent, selectedPlaceKey: null });
  sendPlayback({ type: 'load', duration: view ? durationOf(view.schedule) : 0 });
}

function request(message: Omit<ViewRequest, 'id' | 'hiddenModes'>) {
  if (!worker) {
    worker = new Worker(new URL('./view.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = handleResponse;
    worker.onerror = () => useViewStore.setState({ status: 'failed' });
  }
  const { hiddenModes } = useViewStore.getState();
  worker.postMessage({ ...message, id: ++latestId, hiddenModes } satisfies ViewRequest);
}

/** Call after the database changed. Selects the last 30 days of data. */
export function reloadView() {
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

export function selectPlace(placeKey: string | null) {
  useViewStore.setState({ selectedPlaceKey: placeKey });
}

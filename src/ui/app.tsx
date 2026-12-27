import { useLiveQuery } from 'dexie-react-hooks';
import { ChartNoAxesColumn } from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { copy } from '@/copy';
import { setCovered, setFollowing, showCap } from '@/globe/camera-store';
import { type CountryEntry } from '@/places/map-files';
import { database } from '@/storage/database';
import { reloadView, selectPlace, useViewStore } from '@/view/store';
import type { NameablePlace } from '@/view/types';
import { DatasetMenu } from './dataset-menu';
import { DetailsColumn, DetailsSheet } from './details-panel';
import { ErrorBoundary } from './error-boundary';
import { formatRange, formatTime, placeName } from './format';
import { ImportStatus } from './import-status';
import { MapControls } from './map-controls';
import { PlaceInspector } from './place-inspector';
import { Player } from './player';
import { RangePicker } from './range-picker';
import { Summary } from './summary';
import { UpdatePrompt } from './update-prompt';
import { importSample, useFileImport } from './use-file-import';
import { useIsWide } from './use-is-wide';
import { useShortcuts } from './use-shortcuts';
import { Welcome } from './welcome';

/** Key of the summary among the keys of places. */
const SUMMARY = 'summary';

const Globe = lazy(() => import('@/globe/globe'));

function useCountryNames(): ReadonlyMap<string, string> {
  const [names, setNames] = useState<ReadonlyMap<string, string>>(new Map());
  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}map/countries.json`)
      .then((response) => response.json())
      .then((entries: CountryEntry[]) =>
        setNames(new Map(entries.map(({ code, name }) => [code, name]))),
      )
      .catch(() => undefined);
  }, []);
  return names;
}

export function App() {
  const { status, view, extent, hiddenModes, selectedPlaceKey } = useViewStore();
  const labelRows = useLiveQuery(() => database.placeLabels.toArray());
  const labels = useMemo(
    () => new Map(labelRows?.map(({ placeKey, label }) => [placeKey, label])),
    [labelRows],
  );
  const countryNames = useCountryNames();
  const [isSummaryOpen, setIsSummaryOpen] = useState(false);
  /** What the sheet shows in full. Anything else opens collapsed, so that the globe stays in view. */
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const isWide = useIsWide();
  const [hasGlobeFailed, setHasGlobeFailed] = useState(false);
  const { isDragging, chooseFile, input, onInputChange } = useFileImport();
  useShortcuts();

  useEffect(reloadView, []);

  const range = view?.range;
  const rangeKey = range && `${range.fromDay}-${range.toDay}`;
  useEffect(() => {
    // Hiding a transport mode also makes a new view, but must not move the camera.
    const { view } = useViewStore.getState();
    setFollowing(true);
    if (view?.bounds) showCap(view.bounds);
  }, [rangeKey]);

  const nameOf = useCallback(
    (place: NameablePlace) => placeName(place, labels, countryNames),
    [labels, countryNames],
  );
  const namedPlaces = useMemo(
    () =>
      (view?.places ?? [])
        .filter((place) => labels.has(place.placeKey) || place.kind !== 'other')
        // Names that the user typed win when two labels collide.
        .sort(
          (a, b) =>
            Number(labels.has(b.placeKey)) - Number(labels.has(a.placeKey)) || b.visits - a.visits,
        )
        .map((place) => ({ name: nameOf(place), at: place.at })),
    [view, labels, nameOf],
  );
  const selected = view?.places.find((place) => place.placeKey === selectedPlaceKey) ?? null;
  const onGlobeError = useCallback(() => setHasGlobeFailed(true), []);

  const details = useRef<HTMLElement>(null);
  const focusedKey = useRef<string | null>(null);
  useEffect(() => {
    // The button that changed the panel is gone, so the panel takes the focus.
    if (focusedKey.current !== selectedPlaceKey) details.current?.focus({ preventScroll: true });
    focusedKey.current = selectedPlaceKey;
  }, [selectedPlaceKey]);

  const measureBottom = useCallback((element: HTMLDivElement) => {
    const observer = new ResizeObserver(() => setCovered(element.offsetHeight));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const detailsKey = selected?.placeKey ?? SUMMARY;
  const leavePlace = () => {
    selectPlace(null);
    // The user came from the list in the summary, so show that list again.
    setExpandedKey(SUMMARY);
  };
  const closeSheet = () => {
    selectPlace(null);
    setIsSummaryOpen(false);
  };
  const toggleSummary = () => {
    if (isSummaryOpen && !selected) return closeSheet();
    selectPlace(null);
    setIsSummaryOpen(true);
    setExpandedKey(SUMMARY);
  };
  const heading = view && {
    title: selected ? nameOf(selected) : copy.stats.title,
    subtitle: selected
      ? copy.place.totals(copy.place.visits(selected.visits), formatTime(selected.milliseconds))
      : formatRange(view.range),
  };
  const body =
    view &&
    (selected ? (
      <PlaceInspector
        key={selected.placeKey}
        view={view}
        place={selected}
        label={labels.get(selected.placeKey) ?? ''}
      />
    ) : (
      <Summary
        view={view}
        hiddenModes={hiddenModes}
        nameOf={nameOf}
        countryNames={countryNames}
        onShowGlobe={() => setExpandedKey(null)}
      />
    ));

  return (
    <div className="fixed inset-0 overflow-hidden">
      {hasGlobeFailed ? (
        <p className="absolute inset-0 grid place-items-center p-8 text-center">
          {copy.globeFailed}
        </p>
      ) : (
        <ErrorBoundary onError={onGlobeError}>
          <Suspense>
            <Globe
              namedPlaces={namedPlaces}
              selected={selected?.at ?? null}
              onError={onGlobeError}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      <input
        ref={input}
        type="file"
        accept=".json,application/json"
        aria-label={copy.empty.choose}
        className="hidden"
        onChange={onInputChange}
      />
      <ImportStatus />
      <UpdatePrompt />

      {status === 'loading' && (
        <p
          role="status"
          className="absolute inset-x-0 bottom-8 text-center text-sm text-muted-foreground"
        >
          {copy.loading}
        </p>
      )}
      {status === 'failed' && (
        <p role="alert" className="panel absolute inset-x-4 bottom-8 mx-auto max-w-sm p-4 text-sm">
          {copy.viewFailed}
        </p>
      )}
      {status === 'empty' && (
        <Welcome onChooseFile={chooseFile} onSample={() => void importSample()} />
      )}

      {view && extent && heading && (
        <>
          <header className="pointer-events-none absolute inset-x-3 top-3 z-20 flex items-start justify-between gap-2 sm:inset-x-4 sm:top-4 *:pointer-events-auto">
            <div className="panel flex items-center gap-1 p-1 sm:pl-3">
              <h1 className="hidden text-sm font-semibold sm:block">{copy.appName}</h1>
              <DatasetMenu onChooseFile={chooseFile} />
            </div>
            <div className="panel p-1">
              <RangePicker range={view.range} extent={extent} />
            </div>
          </header>

          {isWide && (
            <DetailsColumn
              ref={details}
              {...heading}
              onBack={selected ? leavePlace : undefined}
              onEscape={leavePlace}
            >
              {body}
            </DetailsColumn>
          )}

          <div
            ref={measureBottom}
            className="pointer-events-none absolute inset-x-3 bottom-3 z-10 flex flex-col gap-2 pb-[env(safe-area-inset-bottom)] *:pointer-events-auto sm:inset-x-4 sm:bottom-4"
          >
            <div className="pointer-events-none! flex items-center justify-between *:pointer-events-auto">
              <MapControls view={view} />
              {!isWide && (
                <Button
                  size="sm"
                  variant="secondary"
                  aria-expanded={isSummaryOpen && !selected}
                  onClick={toggleSummary}
                >
                  <ChartNoAxesColumn />
                  <span className="max-[380px]:sr-only">{copy.stats.open}</span>
                </Button>
              )}
            </div>
            {!isWide && (selected || isSummaryOpen) && (
              <DetailsSheet
                ref={details}
                {...heading}
                isExpanded={expandedKey === detailsKey}
                onExpandedChange={(isExpanded) => setExpandedKey(isExpanded ? detailsKey : null)}
                onBack={selected && isSummaryOpen ? leavePlace : undefined}
                onEscape={selected ? leavePlace : closeSheet}
                onClose={closeSheet}
              >
                {body}
              </DetailsSheet>
            )}
            <Player key={view.items.length === 0 ? 'empty' : 'ready'} view={view} nameOf={nameOf} />
          </div>
        </>
      )}

      {isDragging && (
        <div className="absolute inset-3 z-40 grid place-items-center rounded-2xl border-2 border-dashed border-primary bg-background/80 text-lg font-medium">
          {copy.dropHere}
        </div>
      )}
    </div>
  );
}

import { useLiveQuery } from 'dexie-react-hooks';
import { ChartNoAxesColumn, Grid3x3, Maximize2, Minimize2 } from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { copy } from '@/copy';
import { removeBootRing } from '@/globe/boot-ring';
import { setCovered, setFollowing, showCap, showPlace } from '@/globe/camera-store';
import { cn } from '@/lib/utils';
import { type CountryEntry } from '@/places/map-files';
import { database } from '@/storage/database';
import {
  type Selection,
  type TripRange,
  clearSelection,
  showProgress,
  isInTripList,
  showRecords,
  showTrips,
  startView,
  useViewStore,
} from '@/view/store';
import { tripAt } from '@/view/trips';
import type { JourneyView, NameablePlace } from '@/view/types';
import { DatasetMenu } from './dataset-menu';
import { DetailsColumn, DetailsSheet } from './details-panel';
import { ErrorBoundary } from './error-boundary';
import { formatKm, formatRange, formatTime, placeName } from './format';
import { Hint } from './hint';
import { ImportConflict } from './import-conflict';
import { ImportStatus } from './import-status';
import { JourneyBar, JourneyMenu, type JourneyTool } from './journey-menu';
import { Logo } from './logo';
import { FollowButton, MapControls } from './map-controls';
import { MapSheet } from './map-sheet';
import { ModeStrip } from './mode-strip';
import { PlaceInspector } from './place-inspector';
import { PlaceList } from './place-list';
import { Player } from './player';
import { ProgressPanel } from './progress-panel';
import { RangePicker } from './range-picker';
import { Records } from './records';
import { frameTrip } from './show-trip';
import { Summary } from './summary';
import { Tour } from './tour';
import { TripList, resetTripList } from './trip-list';
import { TourGuide } from './tour-guide';
import { startTour, startTourOnFirstJourney, useTourStore } from './tour-store';
import { TripInspector } from './trip-inspector';
import { HideNotice } from './hide-notice';
import { UpdatePrompt } from './update-prompt';
import { useEndNames } from './use-end-names';
import { AppInfo, AppInfoButton } from './app-info';
import { importSample, useFileImport } from './use-file-import';
import { useIsSideways, useIsTouch, useIsWide } from './use-is-wide';
import { useShortcuts } from './use-shortcuts';
import { Welcome } from './welcome';

const SUMMARY = 'summary';
/** Width of the details at the right side, with the space around them. */
const DETAILS_PIXELS = 304;

/** Identifies what the details show. */
function keyOf(selection: Selection | null): string {
  switch (selection?.kind) {
    case 'place':
      return `place ${selection.placeKey}`;
    case 'places':
      return `places ${selection.placeKeys.join(' ')}`;
    case 'records':
    case 'trips':
      return selection.kind;
    case 'progress':
      return `progress ${selection.countryCode}`;
    case 'trip':
      return `trip ${selection.trip.first}`;
    default:
      return SUMMARY;
  }
}

const Globe = lazy(() => import('@/globe/globe'));
const CompareWindow = lazy(() => import('./compare-window'));
const JourneyCalendar = lazy(() => import('./journey-calendar'));
const ShareEditor = lazy(() => import('./share-editor'));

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
  const { status, view, isUpdating, extent, hiddenModes, selection, openCount, progress } =
    useViewStore();
  const labelRows = useLiveQuery(() => database.placeLabels.toArray());
  const labels = useMemo(
    () => new Map(labelRows?.map(({ placeKey, label }) => [placeKey, label])),
    [labelRows],
  );
  const countryNames = useCountryNames();
  const [isSummaryOpen, setIsSummaryOpen] = useState(false);
  /** What the user expanded or collapsed. Most details open collapsed, so that the globe stays in view. */
  const [toggledKey, setToggledKey] = useState<string | null>(null);
  const isWide = useIsWide();
  const isSideways = useIsSideways();
  const isTouch = useIsTouch();
  /** What the details showed when the map panel opened. The panel closes when that changes. */
  const [mapPanelKey, setMapPanelKey] = useState<string | null>(null);
  const [isMapSheetExpanded, setIsMapSheetExpanded] = useState(true);
  const [hasGlobeFailed, setHasGlobeFailed] = useState(false);
  const { isDragging, chooseFile, input, onInputChange } = useFileImport();
  const [isFocusMode, setIsFocusMode] = useState(false);
  const setFocusMode = useCallback((isOn: boolean) => {
    // Without a journey there is nothing to focus on, and the tour needs the controls.
    if (useTourStore.getState().step !== null) return;
    setIsFocusMode(isOn && useViewStore.getState().view !== null);
  }, []);
  /** The open Journey Recap. Without a trip it shows the whole date range. */
  const [share, setShare] = useState<{ trip: TripRange | null } | null>(null);
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const [isCompareOpen, setIsCompareOpen] = useState(false);
  const closeCalendar = useCallback(() => setIsCalendarOpen(false), []);
  useShortcuts(isFocusMode, setFocusMode);

  // First, so that it sees the first journey arrive.
  useEffect(startTourOnFirstJourney, []);
  useEffect(startView, []);

  const range = view?.range;
  const rangeKey = range && `${range.fromDay}-${range.toDay}`;
  useEffect(() => {
    // Hiding a transport mode also makes a new view, but must not move the camera.
    const { view, selection } = useViewStore.getState();
    setFollowing(true);
    if (view?.bounds) showCap(view.bounds);
    // Something that opened together with the date range.
    if (view && selection?.kind === 'trip') frameTrip(view, selection.trip);
    const placeKey = selection?.kind === 'place' && selection.placeKey;
    const place = view?.places.find((place) => place.placeKey === placeKey);
    if (place) showPlace(place);
  }, [rangeKey, openCount]);

  const nameOf = useCallback(
    (place: NameablePlace) => placeName(place, labels, countryNames),
    [labels, countryNames],
  );
  const namedPlaces = useMemo(
    () =>
      (view?.places ?? [])
        .filter(
          (place) => !place.isHidden && (labels.has(place.placeKey) || place.kind !== 'other'),
        )
        // Names that the user typed win when two labels collide.
        .sort(
          (a, b) =>
            Number(labels.has(b.placeKey)) - Number(labels.has(a.placeKey)) || b.visits - a.visits,
        )
        .map((place) => ({ name: nameOf(place), at: place.at, placeKey: place.placeKey })),
    [view, labels, nameOf],
  );
  const detailsKey = keyOf(selection);
  if (mapPanelKey !== null && mapPanelKey !== detailsKey) setMapPanelKey(null);
  const isMapPanelOpen = mapPanelKey === detailsKey;
  const setMapPanelOpen = (isOpen: boolean) => {
    setMapPanelKey(isOpen ? detailsKey : null);
    setIsMapSheetExpanded(true);
  };
  const place =
    selection?.kind === 'place'
      ? view?.places.find(({ placeKey }) => placeKey === selection.placeKey)
      : undefined;
  const trip = useMemo(
    () => (view && selection?.kind === 'trip' ? tripAt(view.items, selection.trip.first) : null),
    [view, selection],
  );
  const endNames = useEndNames(view?.places ?? null, trip, nameOf);
  const onGlobeError = useCallback(() => {
    setHasGlobeFailed(true);
    removeBootRing();
  }, []);

  const details = useRef<HTMLElement>(null);
  const focusedKey = useRef(SUMMARY);
  useEffect(() => {
    // The button that changed the panel is gone, so the panel takes the focus.
    if (focusedKey.current !== detailsKey) details.current?.focus({ preventScroll: true });
    focusedKey.current = detailsKey;
  }, [detailsKey]);

  const measureBottom = useCallback((element: HTMLDivElement) => {
    const observer = new ResizeObserver(() => setCovered({ bottom: element.offsetHeight }));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const measureTop = useCallback((element: HTMLElement) => {
    const observer = new ResizeObserver(() =>
      setCovered({
        top: element.offsetTop + element.offsetHeight,
        edge: element.offsetLeft,
      }),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const isInCountry = selection?.kind === 'progress' && selection.countryCode !== null;
  const isTripFromList = selection?.kind === 'trip' && isInTripList(selection);
  const leaveSelection = () => {
    if (isInCountry) return showProgress(null);
    if (isTripFromList) {
      setToggledKey(null);
      return showTrips();
    }
    clearSelection();
    // The user came from the list in the summary, so show that list again.
    setToggledKey(SUMMARY);
  };
  let backLabel: string | undefined;
  if (isInCountry) backLabel = copy.details.backToProgress;
  else if (isTripFromList) backLabel = copy.details.backToTrips;
  const activeTool =
    selection?.kind === 'records' || selection?.kind === 'progress'
      ? selection.kind
      : isInTripList(selection)
        ? 'trips'
        : null;
  const openTool = (tool: JourneyTool) => {
    if (tool === 'share') return setShare({ trip: null });
    if (tool === 'compare') return setIsCompareOpen(true);
    setMapPanelOpen(false);
    // Open, also when the user collapsed it last time.
    setToggledKey(null);
    if (tool === activeTool) clearSelection();
    else if (tool === 'records') showRecords();
    else if (tool === 'trips') {
      resetTripList();
      showTrips();
    } else showProgress(null);
  };
  const showTour = () => {
    setMapPanelOpen(false);
    setIsSummaryOpen(false);
    startTour();
  };
  const closeSheet = () => {
    clearSelection();
    setIsSummaryOpen(false);
  };
  const toggleSummary = () => {
    setMapPanelOpen(false);
    if (isSummaryOpen && !selection && !isMapPanelOpen) return closeSheet();
    clearSelection();
    setIsSummaryOpen(true);
    setToggledKey(SUMMARY);
  };
  const describe = (view: JourneyView) => {
    if (place)
      return {
        title: nameOf(place),
        subtitle: copy.place.totals(
          copy.place.visits(place.visits),
          formatTime(place.milliseconds),
        ),
        body: (
          <PlaceInspector
            key={detailsKey}
            view={view}
            place={place}
            label={labels.get(place.placeKey) ?? ''}
          />
        ),
      };
    if (selection?.kind === 'places') {
      const keys = new Set(selection.placeKeys);
      const group = view.places
        .filter(({ placeKey }) => keys.has(placeKey))
        .sort((a, b) => b.visits - a.visits);
      return {
        title: copy.place.group(group.length),
        subtitle: nameOf(group[0]),
        body: <PlaceList key={detailsKey} places={group} nameOf={nameOf} />,
      };
    }
    if (selection?.kind === 'records')
      return {
        title: copy.records.title,
        subtitle: copy.records.subtitle,
        body: <Records nameOf={nameOf} onOpen={() => setToggledKey(null)} />,
      };
    if (selection?.kind === 'trips' && extent)
      return {
        title: copy.trips.title,
        subtitle: formatRange(view.range),
        body: (
          <TripList
            view={view}
            extent={extent}
            hasHiddenModes={hiddenModes.length > 0}
            nameOf={nameOf}
            onOpen={() => setToggledKey(null)}
          />
        ),
      };
    if (selection?.kind === 'progress') {
      const { countryCode } = selection;
      const country = progress?.countries.find(({ code }) => code === countryCode);
      return {
        title: country ? (countryNames.get(country.code) ?? country.code) : copy.progress.title,
        subtitle: country ? copy.progress.title : copy.progress.subtitle,
        body: <ProgressPanel key={detailsKey} country={country} countryNames={countryNames} />,
      };
    }
    if (trip)
      return {
        title: endNames ? copy.player.route(endNames.from, endNames.to) : copy.trip.title,
        subtitle: copy.trip.amounts(
          formatKm(trip.distanceMeters),
          formatTime(trip.end - trip.start),
        ),
        body: (
          <TripInspector
            key={detailsKey}
            view={view}
            trip={trip}
            nameOf={nameOf}
            onShare={() => setShare({ trip })}
          />
        ),
      };
    return {
      title: copy.stats.title,
      subtitle: formatRange(view.range),
      body: (
        <Summary
          view={view}
          hiddenModes={hiddenModes}
          nameOf={nameOf}
          countryNames={countryNames}
        />
      ),
    };
  };
  const isMapSheetOpen = !isWide && !isFocusMode && isMapPanelOpen;
  const isSheetOpen =
    !isWide && !isFocusMode && !isMapSheetOpen && (selection !== null || isSummaryOpen);
  // The heading of a list says too little on its own.
  const opensExpanded =
    selection?.kind === 'places' ||
    selection?.kind === 'records' ||
    selection?.kind === 'trips' ||
    selection?.kind === 'progress';
  // At the side the sheet has the whole height and leaves the globe in view, so it never collapses.
  const isSheetExpanded =
    isSheetOpen && (isSideways || (toggledKey === detailsKey) !== opensExpanded);
  const isMapExpanded = isSideways || isMapSheetExpanded;
  const isSideOpen = isSideways && (isSheetOpen || isMapSheetOpen);
  const coveredRight = (isWide && !isFocusMode) || isSideOpen ? DETAILS_PIXELS : 0;
  useEffect(() => setCovered({ right: coveredRight }), [coveredRight]);
  /** In a small window nothing large covers the space above the summary button. */
  const hasSideSpace =
    !isWide && !isFocusMode && !isSheetExpanded && !(isMapSheetOpen && isMapExpanded);
  const { body, ...heading } = view ? describe(view) : { title: '', subtitle: '', body: null };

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
              selected={place && !place.isHidden ? place.at : null}
              canSelect={!isFocusMode}
              onError={onGlobeError}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      <input
        ref={input}
        type="file"
        multiple
        accept=".json,application/json"
        aria-label={copy.empty.choose}
        className="hidden"
        onChange={onInputChange}
      />
      <ImportStatus />
      <ImportConflict />
      <UpdatePrompt />
      {!isFocusMode && !share && <HideNotice />}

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
      {status === 'empty' && <Welcome onChooseFile={chooseFile} onSample={importSample} />}

      {view && extent && (
        <>
          <header
            ref={measureTop}
            className="pointer-events-none absolute top-(--edge-top) right-(--edge-right) left-(--edge-left) z-20 flex items-start justify-between gap-2 max-[350px]:gap-1 *:pointer-events-auto"
          >
            {!isFocusMode && (
              <div className="panel relative flex shrink-0 items-center gap-1 p-1 pl-2 sm:gap-2 sm:pl-3">
                <Logo className="size-7" />
                <h1 className="hidden text-sm font-semibold sm:block">{copy.appName}</h1>
                <DatasetMenu onChooseFile={chooseFile} onShowTour={showTour} />
                {/* On a phone the dates need the space of the bar, so the button goes below it. */}
                {!isWide && (
                  <AppInfoButton className="upright:absolute upright:top-full upright:left-0 upright:mt-2 upright:rounded-xl upright:border upright:border-border upright:bg-card/92 upright:p-1 upright:shadow-lg upright:shadow-black/40" />
                )}
              </div>
            )}
            {!isFocusMode && (
              <div className="ml-auto max-md:hidden">
                <JourneyBar
                  active={activeTool}
                  canShare={view.statistics.modes.length > 0}
                  onOpen={openTool}
                />
              </div>
            )}
            <div
              className={cn('panel flex min-w-0 p-1', isFocusMode ? 'ml-auto' : 'max-md:ml-auto')}
            >
              {!isFocusMode && (
                <>
                  <RangePicker
                    range={view.range}
                    extent={extent}
                    onOpenCalendar={() => setIsCalendarOpen(true)}
                  />
                  {/* On a phone the dates need the space. The same button is in their menu. */}
                  <Hint text={copy.calendar.title}>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      data-tour="dates"
                      aria-label={copy.calendar.title}
                      onClick={() => setIsCalendarOpen(true)}
                      className="max-sm:hidden"
                    >
                      <Grid3x3 />
                    </Button>
                  </Hint>
                  <JourneyMenu canShare={view.statistics.modes.length > 0} onOpen={openTool} />
                </>
              )}
              <Hint text={isFocusMode ? copy.focus.leave : copy.focus.enter}>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={isFocusMode ? copy.focus.leave : copy.focus.enter}
                  onClick={() => setFocusMode(!isFocusMode)}
                >
                  {isFocusMode ? <Minimize2 /> : <Maximize2 />}
                </Button>
              </Hint>
            </div>
          </header>

          {isWide && !isFocusMode && (
            <DetailsColumn
              ref={details}
              {...heading}
              onBack={selection ? leaveSelection : undefined}
              backLabel={backLabel}
              onEscape={leaveSelection}
            >
              {body}
            </DetailsColumn>
          )}

          <div
            ref={measureBottom}
            data-side={isSideOpen || undefined}
            // A tall window keeps the globe in view. In a low one the open sheet needs the space.
            className={cn(
              'group/stack pointer-events-none absolute right-(--edge-right) bottom-(--edge) left-(--edge-left) z-10 flex max-h-[calc(100dvh-clamp(var(--edge-top)+7.25rem,100dvh-34rem,15rem))] flex-col justify-end gap-2 pb-[env(safe-area-inset-bottom)] [--side:min(18rem,42vw)] data-side:pr-[calc(var(--side)+0.5rem)] *:pointer-events-auto',
            )}
          >
            <div className="group/controls pointer-events-none! relative flex shrink-0 items-center justify-between *:pointer-events-auto">
              {isFocusMode ? (
                <FollowButton view={view} />
              ) : (
                <MapControls
                  view={view}
                  isWide={isWide}
                  isPanelOpen={isMapPanelOpen}
                  showsDownloads={isMapPanelOpen && (isWide || isMapExpanded)}
                  onPanelOpenChange={setMapPanelOpen}
                />
              )}
              {hasSideSpace && view.statistics.modes.length > 0 && (
                <ModeStrip
                  modes={view.statistics.modes.map(({ mode }) => mode)}
                  hiddenModes={hiddenModes}
                />
              )}
              {isWide && !isFocusMode && (
                <div className="pointer-events-none! absolute right-0 bottom-0 flex flex-col items-center *:pointer-events-auto">
                  <TourGuide onAccept={showTour} className="-mb-1.5 size-18" />
                  <AppInfo className="rounded-md bg-background/70" />
                </div>
              )}
              {/* Left of the transport modes, or above them when they lie down. */}
              {hasSideSpace && (
                <TourGuide
                  onAccept={showTour}
                  className="absolute right-13 bottom-full mb-1 size-15 max-[480px]:mb-14 short:right-0 short:mb-15 short:group-has-data-periods/stack:hidden [@media(max-height:21rem)]:hidden"
                />
              )}
              {!isWide && !isFocusMode && (
                <Button
                  size="sm"
                  variant="secondary"
                  aria-expanded={isSummaryOpen && !selection && !isMapPanelOpen}
                  onClick={toggleSummary}
                >
                  <ChartNoAxesColumn />
                  {/* The follow button needs the space of the text. */}
                  <span className="max-[380px]:sr-only max-[431px]:group-has-data-follow/controls:sr-only max-md:group-data-side/stack:sr-only">
                    {copy.stats.open}
                  </span>
                </Button>
              )}
            </div>
            {isMapSheetOpen && (
              <MapSheet
                isExpanded={isMapExpanded}
                onExpandedChange={setIsMapSheetExpanded}
                onClose={() => setMapPanelOpen(false)}
              />
            )}
            {isSheetOpen && (
              <DetailsSheet
                ref={details}
                {...heading}
                isExpanded={isSheetExpanded}
                onExpandedChange={(isExpanded) =>
                  setToggledKey(isExpanded !== opensExpanded ? detailsKey : null)
                }
                onBack={
                  selection && (isSummaryOpen || isInCountry || isTripFromList)
                    ? leaveSelection
                    : undefined
                }
                backLabel={backLabel}
                onEscape={selection ? leaveSelection : closeSheet}
                onClose={closeSheet}
              >
                {body}
              </DetailsSheet>
            )}
            <Player key={view.items.length === 0 ? 'empty' : 'ready'} view={view} nameOf={nameOf} />
          </div>
        </>
      )}

      {view && extent && isCalendarOpen && (
        <Suspense>
          <JourneyCalendar
            range={view.range}
            extent={extent}
            // The weeks of a whole year side by side are too small for a finger.
            isWide={isWide && !isTouch}
            onClose={closeCalendar}
          />
        </Suspense>
      )}

      {view && extent && isCompareOpen && (
        <Suspense>
          <CompareWindow view={view} extent={extent} onClose={() => setIsCompareOpen(false)} />
        </Suspense>
      )}

      {view && extent && share && (
        <Suspense>
          <ShareEditor
            view={view}
            extent={extent}
            trip={share.trip}
            onClose={() => setShare(null)}
          />
        </Suspense>
      )}

      {view && extent && <Tour />}

      {view && isUpdating && (
        <div
          role="progressbar"
          aria-label={copy.updating}
          className="update-bar absolute inset-x-0 top-0 z-40 h-0.5 overflow-hidden"
        />
      )}

      {isDragging && (
        <div className="absolute inset-3 z-40 grid place-items-center rounded-2xl border-2 border-dashed border-primary bg-background/80 text-lg font-medium">
          {copy.dropHere}
        </div>
      )}
    </div>
  );
}

import { useLiveQuery } from 'dexie-react-hooks';
import { ChartNoAxesColumn } from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { copy } from '@/copy';
import { setFollowing, showCap } from '@/globe/camera-store';
import { type CountryEntry } from '@/places/map-files';
import { database } from '@/storage/database';
import { reloadView, useViewStore } from '@/view/store';
import type { NameablePlace } from '@/view/types';
import { DatasetMenu } from './dataset-menu';
import { ErrorBoundary } from './error-boundary';
import { formatRange, placeName } from './format';
import { ImportStatus } from './import-status';
import { MapControls } from './map-controls';
import { PlaceCard } from './place-card';
import { Player } from './player';
import { RangePicker } from './range-picker';
import { Summary } from './summary';
import { UpdatePrompt } from './update-prompt';
import { importSample, useFileImport } from './use-file-import';
import { useShortcuts } from './use-shortcuts';
import { Welcome } from './welcome';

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

  const summary = view && (
    <Summary
      view={view}
      hiddenModes={hiddenModes}
      nameOf={nameOf}
      countryNames={countryNames}
      onPlaceSelected={() => setIsSummaryOpen(false)}
    />
  );

  return (
    <div className="fixed inset-0 overflow-hidden">
      {hasGlobeFailed ? (
        <p className="absolute inset-0 grid place-items-center p-8 text-center">
          {copy.globeFailed}
        </p>
      ) : (
        <ErrorBoundary onError={onGlobeError}>
          <Suspense>
            <Globe namedPlaces={namedPlaces} selected={selected?.at ?? null} onError={onGlobeError}>
              {selected && (
                <PlaceCard
                  key={selected.placeKey}
                  place={selected}
                  name={nameOf(selected)}
                  label={labels.get(selected.placeKey) ?? ''}
                />
              )}
            </Globe>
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

      {view && extent && (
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

          <aside
            aria-label={copy.stats.title}
            className="panel absolute top-20 right-4 z-10 hidden max-h-[calc(100dvh-14rem)] w-72 overflow-y-auto p-4 lg:block"
          >
            {summary}
          </aside>

          <div className="absolute inset-x-3 bottom-3 z-10 flex flex-col gap-2 pb-[env(safe-area-inset-bottom)] sm:inset-x-4 sm:bottom-4">
            <div className="flex items-center justify-between">
              <MapControls view={view} />
              <Sheet open={isSummaryOpen} onOpenChange={setIsSummaryOpen}>
                <SheetTrigger asChild>
                  <Button size="sm" variant="secondary" className="lg:hidden">
                    <ChartNoAxesColumn />
                    {copy.stats.open}
                  </Button>
                </SheetTrigger>
                <SheetContent side="bottom" className="max-h-[75dvh] overflow-y-auto">
                  <SheetHeader className="pb-0">
                    <SheetTitle>{copy.stats.title}</SheetTitle>
                    <SheetDescription>{formatRange(view.range)}</SheetDescription>
                  </SheetHeader>
                  <div className="mx-auto w-full max-w-lg px-4 pb-6">{summary}</div>
                </SheetContent>
              </Sheet>
            </div>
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

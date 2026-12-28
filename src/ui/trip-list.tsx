import { type ReactNode, useMemo } from 'react';
import { create } from 'zustand';
import { Button } from '@/components/ui/button';
import { copy } from '@/copy';
import type { DayRange, TransportMode } from '@/domain/types';
import { cn } from '@/lib/utils';
import { setRange } from '@/view/store';
import {
  type ListedTrip,
  TRIP_ORDERS,
  type TripOrder,
  countModes,
  groupByDay,
  listTrips,
  sortTrips,
} from '@/view/trip-list';
import type { JourneyView, NameablePlace } from '@/view/types';
import {
  formatClock,
  formatCount,
  formatDate,
  formatHours,
  formatKm,
  formatLongDate,
} from './format';
import { Hint } from './hint';
import { ModeIcon } from './mode-icon';
import { Picker, SEGMENT, SEGMENTS } from './picker';
import { showTrip } from './show-trip';
import { useEndNamer } from './use-end-names';

const ROWS_PER_PAGE = 30;

/** Outside the list, so that it looks the same when the user comes back from a trip. */
const useTripListStore = create<{
  order: TripOrder;
  mode: TransportMode | null;
  rows: number;
  /** Start of the trip that the user opened last. */
  opened: number | null;
}>(() => ({ order: 'newest', mode: null, rows: ROWS_PER_PAGE, opened: null }));

/** A new visit to the list starts at its top. */
export const resetTripList = () =>
  useTripListStore.setState({ mode: null, rows: ROWS_PER_PAGE, opened: null });

const showInList = (row: HTMLElement | null) => row?.scrollIntoView({ block: 'center' });

function ModeChip({
  isOn,
  label,
  onClick,
  children,
}: {
  isOn: boolean;
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <Hint text={label}>
      <button
        type="button"
        aria-pressed={isOn}
        aria-label={label}
        onClick={onClick}
        className="flex h-8 shrink-0 cursor-pointer items-center gap-2 rounded-full border border-border px-2.5 text-xs text-muted-foreground tabular-nums outline-none hover:bg-white/5 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring aria-pressed:border-ring aria-pressed:bg-ring/15 aria-pressed:text-foreground pointer-coarse:h-11 pointer-coarse:px-3.5"
      >
        {children}
      </button>
    </Hint>
  );
}

function TripRow({
  trip,
  names,
  showsDay,
  isOpened,
  onOpen,
}: {
  trip: ListedTrip;
  names: { from: string; to: string } | null;
  showsDay: boolean;
  isOpened: boolean;
  onOpen: () => void;
}) {
  const isRoundTrip = trip.from.placeKey !== null && trip.from.placeKey === trip.to.placeKey;
  const others = trip.modes.slice(1);
  return (
    <button
      ref={isOpened ? showInList : undefined}
      type="button"
      onClick={onOpen}
      className={cn('row-button flex gap-3 py-2 text-left', isOpened && 'bg-white/8')}
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-white/5">
        <ModeIcon mode={trip.modes[0]} className="size-4.5" />
        <span className="sr-only">{trip.modes.map((mode) => copy.modes[mode]).join(', ')}</span>
      </span>
      <span className="min-w-0 flex-1">
        {isRoundTrip ? (
          <span className="block truncate">{copy.trips.round(names?.from ?? '')}</span>
        ) : (
          <span className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2">
            <span aria-hidden className="size-1.5 rounded-full border border-muted-foreground" />
            <span className="truncate text-muted-foreground">{names?.from ?? copy.trip.start}</span>
            <span aria-hidden className="size-1.5 rounded-full bg-foreground" />
            <span className="truncate">
              <span className="sr-only">{copy.trips.to} </span>
              {names?.to ?? copy.trip.end}
            </span>
          </span>
        )}
        <span className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground tabular-nums">
          <span className="font-medium text-foreground">{formatKm(trip.distanceMeters)}</span>
          <span>
            {[
              showsDay ? formatDate(trip.day) : formatClock(trip.start, trip.utcOffsetMinutes),
              formatHours(trip.end - trip.start),
            ].join(' · ')}
          </span>
          {others.length > 0 && (
            <span aria-hidden className="ml-auto flex shrink-0 gap-2 pr-1">
              {others.slice(0, 2).map((mode) => (
                <ModeIcon key={mode} mode={mode} className="size-3" />
              ))}
              {others.length > 2 && `+${others.length - 2}`}
            </span>
          )}
        </span>
      </span>
    </button>
  );
}

/** Every trip in the date range, by day or by distance. A click opens the trip on the globe. */
export function TripList({
  view,
  extent,
  hasHiddenModes,
  nameOf,
  onOpen,
}: {
  view: JourneyView;
  extent: DayRange;
  hasHiddenModes: boolean;
  nameOf: (place: NameablePlace) => string;
  onOpen: () => void;
}) {
  const { order, mode: chosenMode, rows, opened } = useTripListStore();
  const all = useMemo(() => listTrips(view.items), [view]);
  const modes = useMemo(() => countModes(all), [all]);
  // Another date range can lack the mode.
  const mode = modes.some((each) => each.mode === chosenMode) ? chosenMode : null;
  const trips = useMemo(
    () => sortTrips(mode ? all.filter(({ modes }) => modes.includes(mode)) : all, order),
    [all, mode, order],
  );
  const days = useMemo(
    () => new Map(groupByDay(sortTrips(trips, 'newest')).map((g) => [g.day, g])),
    [trips],
  );
  const shown = trips.slice(0, rows);
  const namesOf = useEndNamer(view.places, shown, nameOf);
  const isAllTime = view.range.fromDay <= extent.fromDay && view.range.toDay >= extent.toDay;
  const change = (state: Partial<ReturnType<typeof useTripListStore.getState>>) =>
    useTripListStore.setState({ rows: ROWS_PER_PAGE, opened: null, ...state });

  const rowOf = (trip: ListedTrip) => (
    <TripRow
      trip={trip}
      names={namesOf(trip)}
      showsDay={order === 'longest'}
      isOpened={trip.start === opened}
      onOpen={() => {
        useTripListStore.setState({ opened: trip.start });
        onOpen();
        showTrip(view, trip);
      }}
    />
  );
  return (
    <div className="flex flex-col gap-3 text-sm">
      <div>
        <p className="flex items-baseline gap-2">
          <span className="text-3xl font-semibold tracking-tight tabular-nums">
            {formatCount(trips.length)}
          </span>
          <span className="text-muted-foreground">
            {mode ? copy.trips.of(formatCount(all.length)) : copy.trips.unit(all.length)}
          </span>
          {!isAllTime && (
            <Button
              size="sm"
              variant="secondary"
              aria-label={copy.trips.allTimeLabel}
              className="ml-auto self-center"
              onClick={() => {
                change({});
                setRange(extent);
              }}
            >
              {copy.trips.allTime}
            </Button>
          )}
        </p>
        <p className="text-xs text-muted-foreground tabular-nums">
          {copy.trips.totals(
            formatKm(trips.reduce((sum, { distanceMeters }) => sum + distanceMeters, 0)),
            formatCount(days.size),
            days.size,
          )}
        </p>
        {hasHiddenModes && (
          <p className="mt-1 text-xs text-muted-foreground">{copy.trips.hidden}</p>
        )}
      </div>
      {all.length > 0 && (
        <>
          {/* One row in a small window, so that the list gets the space. */}
          {modes.length > 1 && (
            <div
              role="group"
              aria-label={copy.stats.transport} // One row in a small window, so that the list gets the space.
              className="flex flex-wrap gap-1.5 max-lg:-mx-4 max-lg:flex-nowrap max-lg:overflow-x-auto max-lg:px-4 max-lg:py-0.5 max-lg:[scrollbar-width:none]"
            >
              <ModeChip
                isOn={mode === null}
                label={copy.trips.allModes}
                onClick={() => change({ mode: null })}
              >
                {copy.trips.all}
              </ModeChip>
              {modes.map((each) => (
                <ModeChip
                  key={each.mode}
                  isOn={mode === each.mode}
                  label={copy.trips.withMode(copy.modes[each.mode], each.trips)}
                  onClick={() => change({ mode: mode === each.mode ? null : each.mode })}
                >
                  <ModeIcon mode={each.mode} className="size-3.5" />
                  {formatCount(each.trips)}
                </ModeChip>
              ))}
            </div>
          )}
          <Picker
            title={copy.trips.order}
            names={TRIP_ORDERS}
            current={order}
            onChoose={(order) => change({ order })}
            className={cn(SEGMENTS, 'grid-cols-2')}
            itemClassName={cn(SEGMENT, 'min-h-8 pointer-coarse:min-h-11')}
          >
            {(name) => copy.trips.orders[name]}
          </Picker>
        </>
      )}
      {order === 'longest' ? (
        <ul>
          {shown.map((trip) => (
            <li key={trip.start}>{rowOf(trip)}</li>
          ))}
        </ul>
      ) : (
        groupByDay(shown).map((group) => {
          const day = days.get(group.day)!;
          return (
            <section key={group.day} aria-label={formatLongDate(group.day)}>
              <h3 className="flex items-baseline justify-between gap-2 border-t border-border pt-2.5 pb-1 text-xs font-medium">
                {formatLongDate(group.day)}
                <span className="font-normal text-muted-foreground tabular-nums">
                  {copy.records.trips(day.trips.length)}
                </span>
              </h3>
              <ul>
                {group.trips.map((trip) => (
                  <li key={trip.start}>{rowOf(trip)}</li>
                ))}
              </ul>
            </section>
          );
        })
      )}
      {all.length === 0 && <p className="text-muted-foreground">{copy.trips.none}</p>}
      {trips.length > rows && (
        <Button
          size="sm"
          variant="ghost"
          onClick={() => useTripListStore.setState({ rows: rows + ROWS_PER_PAGE, opened: null })}
        >
          {copy.details.more(formatCount(trips.length - rows))}
        </Button>
      )}
    </div>
  );
}

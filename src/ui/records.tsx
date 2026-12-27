import { CalendarCheck, MapPin, Route } from 'lucide-react';
import { type ComponentType, useEffect } from 'react';
import { copy } from '@/copy';
import type { DayRange } from '@/domain/types';
import { type Selection, openRange, requestRecords, useViewStore } from '@/view/store';
import { tripAt } from '@/view/trips';
import type { JourneyView, NameablePlace } from '@/view/types';
import { formatDate, formatKm, formatRange, formatTime } from './format';
import { useEndNames } from './use-end-names';

function RecordRow({
  icon: Icon,
  title,
  value,
  name,
  details,
  onOpen,
}: {
  icon: ComponentType<{ className?: string }>;
  title: string;
  value: string;
  name?: string;
  details: string;
  onOpen: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className="flex w-full cursor-pointer gap-3 rounded-lg bg-white/4 p-3 text-left outline-none hover:bg-white/8 focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Icon aria-hidden className="mt-0.5 size-4.5 shrink-0 text-ring" />
        <span className="flex min-w-0 flex-col">
          <span className="text-xs text-muted-foreground">{title}</span>
          <span className="text-lg leading-snug font-semibold tabular-nums">{value}</span>
          {name && <span className="mt-0.5">{name}</span>}
          <span className="mt-0.5 text-xs text-muted-foreground tabular-nums">{details}</span>
        </span>
      </button>
    </li>
  );
}

/** The records of the whole timeline. Each one opens its days on the globe. */
export function Records({
  nameOf,
  onOpen,
}: {
  nameOf: (place: NameablePlace) => string;
  onOpen: () => void;
}) {
  const records = useViewStore((state) => state.records);
  useEffect(() => {
    if (!records) requestRecords();
  }, [records]);
  const { longestTrip, busiestDay, newestPlace } = records ?? {};
  const endNames = useEndNames(longestTrip?.places ?? null, longestTrip?.trip ?? null, nameOf);

  const open = (range: DayRange, select: (view: JourneyView) => Selection | null) => {
    onOpen();
    openRange(range, select);
  };

  if (!records)
    return (
      <p role="status" className="text-sm text-muted-foreground">
        {copy.loading}
      </p>
    );
  return (
    <ul className="flex flex-col gap-2 text-sm">
      {longestTrip && (
        <RecordRow
          icon={Route}
          title={copy.records.longestTrip}
          value={formatKm(longestTrip.trip.distanceMeters)}
          name={endNames ? copy.player.route(endNames.from, endNames.to) : undefined}
          details={[
            formatRange(longestTrip.range),
            formatTime(longestTrip.trip.end - longestTrip.trip.start),
          ].join(' · ')}
          onOpen={() =>
            open(longestTrip.range, ({ items }) => {
              const trip = tripAt(
                items,
                items.findIndex(
                  ({ kind, start }) => kind === 'leg' && start === longestTrip.trip.start,
                ),
              );
              return trip && { kind: 'trip', trip };
            })
          }
        />
      )}
      {busiestDay && (
        <RecordRow
          icon={CalendarCheck}
          title={copy.records.busiestDay}
          value={copy.records.trips(busiestDay.trips)}
          details={[formatDate(busiestDay.range.fromDay), formatKm(busiestDay.meters)].join(' · ')}
          onOpen={() => open(busiestDay.range, () => null)}
        />
      )}
      {newestPlace && (
        <RecordRow
          icon={MapPin}
          title={copy.records.newestPlace}
          value={nameOf(newestPlace.place)}
          details={[
            copy.records.firstVisit(formatDate(newestPlace.range.fromDay)),
            copy.place.visits(newestPlace.place.visits),
          ].join(' · ')}
          onOpen={() =>
            open(newestPlace.range, () => ({
              kind: 'place',
              placeKey: newestPlace.place.placeKey,
            }))
          }
        />
      )}
      {!longestTrip && !busiestDay && !newestPlace && (
        <li className="text-muted-foreground">{copy.records.none}</li>
      )}
    </ul>
  );
}

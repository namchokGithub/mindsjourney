import { Play, Share2 } from 'lucide-react';
import { useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { copy } from '@/copy';
import { MODE_COLORS } from '@/globe/palette';
import { cn } from '@/lib/utils';
import { sendPlayback, usePlaybackStore } from '@/playback/store';
import { type Trip, pairOf, sameTrips } from '@/view/trips';
import type { JourneyView, NameablePlace } from '@/view/types';
import { Figure } from './figure';
import { formatCount, formatKm, formatMoment, formatTime } from './format';
import { MODE_ICONS } from '@/globe/mode-icons';
import { PagedList } from './paged-list';
import { seekTo } from './seek';
import { showTrip } from './show-trip';

function playFrom(view: JourneyView, trip: Trip) {
  seekTo(view.schedule.seconds[trip.first]);
  if (usePlaybackStore.getState().status !== 'playing') sendPlayback({ type: 'toggle' });
}

/** What the timeline knows about one trip, and the other trips between the same two places. */
export function TripInspector({
  view,
  trip,
  nameOf,
  onShare,
}: {
  view: JourneyView;
  trip: Trip;
  nameOf: (place: NameablePlace) => string;
  onShare: () => void;
}) {
  const legs = view.items.slice(trip.first, trip.last + 1).filter((item) => item.kind === 'leg');
  const others = useMemo(() => sameTrips(view.items, trip), [view, trip]);
  const isEstimated = useMemo(
    () => view.estimated.items.some((item) => item >= trip.first && item <= trip.last),
    [view, trip],
  );
  const placeNames = useMemo(
    () => new Map(view.places.map((place) => [place.placeKey, nameOf(place)])),
    [view, nameOf],
  );
  const hasUnknownEnd = !trip.from.placeKey || !trip.to.placeKey;

  return (
    <div className="flex flex-col gap-4 text-sm">
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" onClick={() => playFrom(view, trip)}>
          <Play />
          {copy.trip.play}
        </Button>
        <Button size="sm" variant="secondary" onClick={onShare}>
          <Share2 />
          {copy.share.open}
        </Button>
      </div>
      <dl>
        <Figure label={copy.trip.start} value={formatMoment(trip.start, trip.utcOffsetMinutes)} />
        <Figure
          label={copy.trip.end}
          value={formatMoment(trip.end, legs[legs.length - 1].utcOffsetMinutes)}
        />
        <Figure label={copy.trip.distance} value={formatKm(trip.distanceMeters)} />
        <Figure label={copy.trip.time} value={formatTime(trip.end - trip.start)} />
      </dl>
      <section>
        <h3 className="mb-1.5 font-medium">{copy.stats.transport}</h3>
        <ul className="flex flex-col gap-1.5">
          {legs.map((leg, i) => {
            const Icon = MODE_ICONS[leg.mode];
            return (
              <li key={i} className="flex items-center gap-2">
                <Icon
                  aria-hidden
                  className="size-4 shrink-0"
                  style={{ color: MODE_COLORS[leg.mode] }}
                />
                <span className="flex-1">{copy.modes[leg.mode]}</span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {copy.trip.amounts(formatKm(leg.distanceMeters), formatTime(leg.end - leg.start))}
                </span>
              </li>
            );
          })}
        </ul>
        {isEstimated && (
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            {copy.trip.estimated}
          </p>
        )}
      </section>
      {hasUnknownEnd && (
        <p className="text-xs leading-relaxed text-muted-foreground">{copy.trip.unknownEnd}</p>
      )}
      {pairOf(trip) && (
        <section>
          <h3 className="font-medium">
            {copy.trip.count(formatCount(others.length), others.length)}
          </h3>
          <p className="mb-1.5 text-xs text-muted-foreground">{copy.trip.countHint}</p>
          <PagedList items={others} keyOf={(other) => other.first}>
            {(other) => {
              const isShown = other.first === trip.first;
              return (
                <button
                  type="button"
                  aria-current={isShown || undefined}
                  className={cn('row-button text-left', isShown && 'bg-white/8')}
                  onClick={() => showTrip(view, other)}
                >
                  <span className="block tabular-nums">
                    {formatMoment(other.start, other.utcOffsetMinutes)}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {copy.trip.row(
                      placeNames.get(other.to.placeKey!) ?? '',
                      formatKm(other.distanceMeters),
                      formatTime(other.end - other.start),
                    )}
                  </span>
                </button>
              );
            }}
          </PagedList>
        </section>
      )}
    </div>
  );
}

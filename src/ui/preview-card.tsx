import { useEffect, useState } from 'react';
import { copy } from '@/copy';
import type { LatLng } from '@/domain/types';
import { MODE_COLORS } from '@/globe/palette';
import { fetchCities, fetchCountries } from '@/places/map-files';
import { type PlaceContext, createPlaceLookup } from '@/places/place-lookup';
import { toTimelineTime } from '@/timeline/build-schedule';
import type { JourneyView, LegEnd, NameablePlace } from '@/view/types';
import { formatKm, formatMoment, formatMoments, formatTime } from './format';
import { MODE_ICONS } from './mode-icons';

type Lookup = (at: LatLng) => PlaceContext;
let lookupPromise: Promise<Lookup> | null = null;

function loadLookup(): Promise<Lookup> {
  lookupPromise ??= Promise.all([fetchCountries(), fetchCities()]).then((files) =>
    createPlaceLookup(...files),
  );
  // A failed download may work the next time.
  lookupPromise.catch(() => (lookupPromise = null));
  return lookupPromise;
}

/** Trips without a visit at one end need the nearest city. The map files load on first use. */
function usePlaceLookup(isNeeded: boolean): Lookup | null {
  const [lookup, setLookup] = useState<Lookup | null>(null);
  useEffect(() => {
    if (!isNeeded || lookup) return;
    let isStale = false;
    loadLookup().then(
      (loaded) => !isStale && setLookup(() => loaded),
      () => undefined,
    );
    return () => {
      isStale = true;
    };
  }, [isNeeded, lookup]);
  return lookup;
}

/** Says when and where the pointed part of the journey took place. */
export function PreviewCard({
  view,
  index,
  seconds,
  nameOf,
}: {
  view: JourneyView;
  index: number;
  seconds: number;
  nameOf: (place: NameablePlace) => string;
}) {
  const item = view.items[index];
  const lookup = usePlaceLookup(item.kind === 'leg' && !(item.from.placeKey && item.to.placeKey));
  const placeOf = (key: string | null) => view.places.find((place) => place.placeKey === key);

  if (item.kind === 'visit') {
    const place = placeOf(item.placeKey);
    return (
      <>
        <p className="text-muted-foreground tabular-nums">
          {formatMoments(item.start, item.end, item.utcOffsetMinutes)}
        </p>
        {place && <p className="font-medium">{nameOf(place)}</p>}
      </>
    );
  }

  const nameOfEnd = ({ at, placeKey }: LegEnd): string | null => {
    const place = placeOf(placeKey);
    if (place) return nameOf(place);
    return lookup && nameOf({ placeKey: '', kind: 'other', at, ...lookup(at) });
  };
  const [from, to] = [nameOfEnd(item.from), nameOfEnd(item.to)];
  const Icon = MODE_ICONS[item.mode];
  return (
    <>
      <p className="text-muted-foreground tabular-nums">
        {formatMoment(toTimelineTime(view.schedule, seconds), item.utcOffsetMinutes)}
      </p>
      <p className="flex items-center gap-1.5">
        <Icon aria-hidden className="size-3.5 shrink-0" style={{ color: MODE_COLORS[item.mode] }} />
        {copy.player.trip(
          copy.modes[item.mode],
          formatKm(item.distanceMeters),
          formatTime(item.end - item.start),
        )}
      </p>
      {from && to && (
        <p className="font-medium">{from === to ? from : copy.player.route(from, to)}</p>
      )}
    </>
  );
}

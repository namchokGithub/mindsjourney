import { useEffect, useMemo, useState } from 'react';
import type { LatLng } from '@/domain/types';
import { fetchCities, fetchCountries } from '@/places/map-files';
import { type PlaceContext, createPlaceLookup } from '@/places/place-lookup';
import type { LegEnd, NameablePlace } from '@/view/types';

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

type Ends = { from: LegEnd; to: LegEnd };
type EndNames = { from: string; to: string };

/** Names both ends of any of the trips. Null until the map files for unknown ends are there. */
export function useEndNamer(
  places: NameablePlace[],
  trips: Ends[],
  nameOf: (place: NameablePlace) => string,
): (trip: Ends) => EndNames | null {
  const lookup = usePlaceLookup(trips.some(({ from, to }) => !(from.placeKey && to.placeKey)));
  const placeOf = useMemo(() => new Map(places.map((place) => [place.placeKey, place])), [places]);
  const nameOfEnd = ({ at, placeKey }: LegEnd): string | null => {
    const place = placeKey !== null && placeOf.get(placeKey);
    if (place) return nameOf(place);
    return lookup && nameOf({ placeKey: '', kind: 'other', at, ...lookup(at) });
  };
  return (trip) => {
    const [from, to] = [nameOfEnd(trip.from), nameOfEnd(trip.to)];
    return from && to ? { from, to } : null;
  };
}

const NO_PLACES: NameablePlace[] = [];

/** Names both ends of a trip. Null without a trip, or until the map files are there. */
export function useEndNames(
  places: NameablePlace[] | null,
  trip: Ends | null,
  nameOf: (place: NameablePlace) => string,
): EndNames | null {
  const namesOf = useEndNamer(places ?? NO_PLACES, trip ? [trip] : [], nameOf);
  return places && trip && namesOf(trip);
}

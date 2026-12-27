import { useEffect, useState } from 'react';
import type { LatLng } from '@/domain/types';
import { fetchCities, fetchCountries } from '@/places/map-files';
import { type PlaceContext, createPlaceLookup } from '@/places/place-lookup';
import type { JourneyView, LegEnd, NameablePlace } from '@/view/types';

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

/** Names both ends of a trip. Null without a trip, or until the map files are there. */
export function useEndNames(
  view: JourneyView | null,
  trip: { from: LegEnd; to: LegEnd } | null,
  nameOf: (place: NameablePlace) => string,
): { from: string; to: string } | null {
  const lookup = usePlaceLookup(trip !== null && !(trip.from.placeKey && trip.to.placeKey));
  if (!view || !trip) return null;
  const nameOfEnd = ({ at, placeKey }: LegEnd): string | null => {
    const place = view.places.find((place) => place.placeKey === placeKey);
    if (place) return nameOf(place);
    return lookup && nameOf({ placeKey: '', kind: 'other', at, ...lookup(at) });
  };
  const [from, to] = [nameOfEnd(trip.from), nameOfEnd(trip.to)];
  return from && to ? { from, to } : null;
}

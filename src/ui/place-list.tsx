import { copy } from '@/copy';
import { showPlace } from '@/globe/camera-store';
import { selectPlace } from '@/view/store';
import type { PlaceSummary } from '@/view/types';
import { PagedList } from './paged-list';

/** Rows that open a place. */
export function PlaceList({
  places,
  nameOf,
}: {
  places: PlaceSummary[];
  nameOf: (place: PlaceSummary) => string;
}) {
  return (
    <PagedList items={places} keyOf={(place) => place.placeKey}>
      {(place) => (
        <button
          type="button"
          className="row-button flex items-baseline justify-between gap-3 text-sm"
          onClick={() => {
            showPlace(place.at);
            selectPlace(place.placeKey);
          }}
        >
          <span className="truncate">{nameOf(place)}</span>
          <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
            {copy.place.visits(place.visits)}
          </span>
        </button>
      )}
    </PagedList>
  );
}

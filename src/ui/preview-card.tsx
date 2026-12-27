import { copy } from '@/copy';
import { MODE_COLORS } from '@/globe/palette';
import { toTimelineTime } from '@/timeline/build-schedule';
import type { JourneyView, NameablePlace } from '@/view/types';
import { formatKm, formatMoment, formatMoments, formatTime } from './format';
import { MODE_ICONS } from '@/globe/mode-icons';
import { useEndNames } from './use-end-names';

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
  const names = useEndNames(view.places, item.kind === 'leg' ? item : null, nameOf);

  if (item.kind === 'visit') {
    const place = view.places.find(({ placeKey }) => placeKey === item.placeKey);
    return (
      <>
        <p className="text-muted-foreground tabular-nums">
          {formatMoments(item.start, item.end, item.utcOffsetMinutes)}
        </p>
        {place && <p className="font-medium">{nameOf(place)}</p>}
      </>
    );
  }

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
      {names && <p className="font-medium">{copy.player.route(names.from, names.to)}</p>}
    </>
  );
}

import { Pencil } from 'lucide-react';
import { type FormEvent, useId, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { copy } from '@/copy';
import { cn } from '@/lib/utils';
import { usePlaybackStore } from '@/playback/store';
import { database } from '@/storage/database';
import { setPlaceLabel } from '@/storage/repository';
import { itemAt } from '@/timeline/build-schedule';
import { placeHistory } from '@/view/place-history';
import type { JourneyView, PlaceSummary } from '@/view/types';
import { Figure } from './figure';
import { formatCount, formatDay, formatMoments, formatTime } from './format';
import { seekTo } from './seek';

const ROWS_PER_PAGE = 20;

function RenameForm({
  placeKey,
  label,
  onClose,
}: {
  placeKey: string;
  label: string;
  onClose: () => void;
}) {
  const id = useId();
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = new FormData(event.currentTarget).get('label');
    await setPlaceLabel(database, placeKey, String(value ?? ''));
    onClose();
  };
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(event) => void save(event)}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        // Escape leaves the form first, and the place only after that.
        event.stopPropagation();
        onClose();
      }}
    >
      <label htmlFor={id} className="text-xs text-muted-foreground">
        {copy.place.rename}
      </label>
      <Input
        id={id}
        name="label"
        autoFocus
        defaultValue={label}
        maxLength={80}
        placeholder={copy.place.placeholder}
      />
      <div className="flex gap-2">
        <Button type="submit" size="sm">
          {copy.place.save}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onClose}>
          {copy.place.cancel}
        </Button>
      </div>
    </form>
  );
}

/** What the timeline knows about one place in the date range. */
export function PlaceInspector({
  view,
  place,
  label,
}: {
  view: JourneyView;
  place: PlaceSummary;
  label: string;
}) {
  const [isRenaming, setIsRenaming] = useState(false);
  const [rows, setRows] = useState(ROWS_PER_PAGE);
  const history = useMemo(() => placeHistory(view, place.placeKey), [view, place.placeKey]);
  const playing = usePlaybackStore((state) => itemAt(view.schedule, state.seconds));
  const [last, first] = [history[0], history[history.length - 1]];

  return (
    <div className="flex flex-col gap-4 text-sm">
      {isRenaming ? (
        <RenameForm placeKey={place.placeKey} label={label} onClose={() => setIsRenaming(false)} />
      ) : (
        <Button
          size="sm"
          variant="secondary"
          className="self-start"
          onClick={() => setIsRenaming(true)}
        >
          <Pencil />
          {label ? copy.place.changeName : copy.place.addName}
        </Button>
      )}
      <dl>
        <Figure label={copy.place.first} value={formatDay(first.start, first.utcOffsetMinutes)} />
        <Figure label={copy.place.last} value={formatDay(last.start, last.utcOffsetMinutes)} />
        <Figure label={copy.place.average} value={formatTime(place.milliseconds / place.visits)} />
      </dl>
      <section>
        <h3 className="mb-1.5 font-medium">{copy.place.history}</h3>
        <ul className="flex flex-col">
          {history.slice(0, rows).map((visit) => {
            const isPlaying = visit.itemIndex === playing;
            return (
              <li key={visit.itemIndex}>
                <button
                  type="button"
                  aria-current={isPlaying || undefined}
                  className={cn('row-button text-left', isPlaying && 'bg-white/8')}
                  onClick={() => seekTo(visit.seconds)}
                >
                  <span className="block tabular-nums">
                    {formatMoments(visit.start, visit.end, visit.utcOffsetMinutes)}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {formatTime(visit.end - visit.start)}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        {history.length > rows && (
          <Button
            size="sm"
            variant="ghost"
            className="mt-1 w-full"
            onClick={() => setRows(rows + ROWS_PER_PAGE)}
          >
            {copy.place.more(formatCount(history.length - rows))}
          </Button>
        )}
      </section>
    </div>
  );
}

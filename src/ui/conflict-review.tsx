import { CalendarRange, LoaderCircle, X } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Dialog, RadioGroup } from 'radix-ui';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { copy } from '@/copy';
import { clipRanges } from '@/domain/day-ranges';
import type { Dataset, DayRange } from '@/domain/types';
import { database } from '@/storage/database';
import { chooseDays, preferDataset } from '@/storage/repository';
import { rankDatasets } from '@/timeline/resolve-timeline';
import { reloadDays, requestOverlaps, useViewStore } from '@/view/store';
import { DayInput } from './day-input';
import { formatCount, formatRange } from './format';
import { RadioOption } from './radio-option';

const change = async (saved: Promise<void>, days: DayRange) => {
  await saved;
  reloadDays([days]);
};

/** The days on which one file of the pair counts whatever the choice for the rest is. */
function ChosenDays({ range, pair }: { range: DayRange; pair: Dataset[] }) {
  const chosen = pair
    .flatMap((dataset) => clipRanges(dataset.days ?? [], range).map((days) => ({ dataset, days })))
    .sort((a, b) => a.days.fromDay - b.days.fromDay);
  if (chosen.length === 0) return null;
  return (
    <ul className="mt-2 flex flex-col divide-y divide-border rounded-lg bg-muted/50 px-3">
      {chosen.map(({ dataset, days }) => (
        <li key={days.fromDay} className="flex items-center gap-2 py-1.5">
          <div className="min-w-0 flex-1">
            <p className="tabular-nums">{formatRange(days)}</p>
            <p className="truncate text-xs text-muted-foreground">{dataset.fileName}</p>
          </div>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={copy.review.removeDays(formatRange(days), dataset.fileName)}
            onClick={() => void change(chooseDays(database, days, null), days)}
          >
            <X />
          </Button>
        </li>
      ))}
    </ul>
  );
}

/** Asks for some days on which the other file of the pair counts. */
function DaysForm({ range, other }: { range: DayRange; other: Dataset }) {
  const [days, setDays] = useState<DayRange | null>(null);
  if (!days)
    return (
      <Button
        size="sm"
        variant="ghost"
        className="mt-2"
        onClick={() => setDays({ fromDay: range.fromDay, toDay: range.fromDay })}
      >
        <CalendarRange />
        {copy.review.addDays}
      </Button>
    );
  return (
    <div className="mt-2 flex flex-col gap-3 rounded-lg border border-border p-3">
      <div className="grid grid-cols-2 gap-2">
        <DayInput
          edge="from"
          label={copy.range.from}
          day={days.fromDay}
          min={range.fromDay}
          max={range.toDay}
          onChange={(fromDay) => setDays({ fromDay, toDay: Math.max(fromDay, days.toDay) })}
        />
        <DayInput
          edge="to"
          label={copy.range.to}
          day={days.toDay}
          min={days.fromDay}
          max={range.toDay}
          onChange={(toDay) => setDays({ ...days, toDay })}
        />
      </div>
      <div className="flex justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={() => setDays(null)}>
          {copy.review.cancelDays}
        </Button>
        <Button
          size="sm"
          className="min-w-0 shrink"
          onClick={() => {
            setDays(null);
            void change(chooseDays(database, days, other.id), days);
          }}
        >
          <span className="truncate">{copy.review.useFor(other.fileName)}</span>
        </Button>
      </div>
    </div>
  );
}

function Overlaps() {
  const datasets = useLiveQuery(() => database.datasets.toArray());
  const overlaps = useViewStore((state) => state.overlaps);
  useEffect(() => {
    if (!overlaps) requestOverlaps();
  }, [overlaps]);

  if (!datasets || !overlaps) return <p className="text-muted-foreground">{copy.review.loading}</p>;
  if (overlaps.length === 0) return <p className="text-muted-foreground">{copy.review.none}</p>;
  const ranked = rankDatasets(datasets);
  return (
    <ul className="flex flex-col gap-5">
      {overlaps.map(({ ids, range, differing }) => {
        const pair = ranked.filter(({ id }) => ids.includes(id));
        const days = formatRange(range);
        return (
          <li key={ids.join()}>
            <p className="font-medium">{days}</p>
            <p className="text-xs text-muted-foreground tabular-nums">
              {copy.conflict.differing(formatCount(differing))}
            </p>
            <RadioGroup.Root
              aria-label={copy.review.choice(days)}
              value={pair[0]?.id ?? ''}
              onValueChange={(id) => void change(preferDataset(database, id), range)}
              className="mt-2 flex flex-col gap-2"
            >
              {/* The order of the pair stays, so that a choice does not move the files. */}
              {ids.map((id) => {
                const dataset = pair.find((each) => each.id === id);
                return (
                  dataset && (
                    <RadioOption
                      key={id}
                      value={id}
                      name={dataset.fileName}
                      hint={copy.datasets.counts(
                        formatCount(dataset.counts.visits),
                        formatCount(dataset.counts.activities),
                      )}
                    />
                  )
                );
              })}
            </RadioGroup.Root>
            <ChosenDays range={range} pair={pair} />
            {pair[1] && <DaysForm range={range} other={pair[1]} />}
          </li>
        );
      })}
    </ul>
  );
}

export function ReviewWindow({
  isOpen,
  onOpenChange,
}: {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
}) {
  const isUpdating = useViewStore((state) => state.isUpdating);
  return (
    <Dialog.Root open={isOpen} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 animate-in bg-black/50 fade-in-0 motion-reduce:animate-none" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 animate-in flex-col rounded-xl bg-popover text-sm text-popover-foreground ring-1 ring-foreground/10 outline-none fade-in-0 zoom-in-95 motion-reduce:animate-none">
          <div className="flex items-start gap-3 p-4 pb-3">
            <div className="flex-1">
              <Dialog.Title className="text-base font-semibold">{copy.review.title}</Dialog.Title>
              <Dialog.Description className="mt-1 text-pretty text-muted-foreground">
                {copy.review.body}
              </Dialog.Description>
            </div>
            {isUpdating && (
              <LoaderCircle
                role="status"
                aria-label={copy.updating}
                className="mt-1.5 size-4 shrink-0 animate-spin text-muted-foreground motion-reduce:animate-none"
              />
            )}
            <Dialog.Close asChild>
              <Button size="icon-sm" variant="ghost" aria-label={copy.review.close}>
                <X />
              </Button>
            </Dialog.Close>
          </div>
          <div className="min-h-0 overflow-y-auto overscroll-contain p-4 pt-1">
            <Overlaps />
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** The button on the result of an import, and the window with all files that differ. */
export function ConflictReview() {
  const [isOpen, setIsOpen] = useState(false);
  const datasets = useLiveQuery(() => database.datasets.toArray());
  // Of one file alone, there is nothing to choose.
  if (!datasets || datasets.some(({ isOnly }) => isOnly)) return null;
  return (
    <>
      <Button size="sm" variant="secondary" onClick={() => setIsOpen(true)}>
        {copy.review.open}
      </Button>
      <ReviewWindow isOpen={isOpen} onOpenChange={setIsOpen} />
    </>
  );
}

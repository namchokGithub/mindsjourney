import { X } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Dialog, RadioGroup } from 'radix-ui';
import { useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { copy } from '@/copy';
import { database } from '@/storage/database';
import { preferDataset } from '@/storage/repository';
import { rankDatasets } from '@/timeline/resolve-timeline';
import { reloadRange, requestOverlaps, useViewStore } from '@/view/store';
import { formatCount, formatRange } from './format';
import { RadioOption } from './radio-option';

function Overlaps() {
  const datasets = useLiveQuery(() => database.datasets.toArray());
  const overlaps = useViewStore((state) => state.overlaps);
  useEffect(() => {
    if (!overlaps) requestOverlaps();
  }, [overlaps]);

  if (!datasets || !overlaps) return <p className="text-muted-foreground">{copy.review.loading}</p>;
  if (overlaps.length === 0) return <p className="text-muted-foreground">{copy.review.none}</p>;
  const ranked = rankDatasets(datasets);
  const prefer = async (datasetId: string) => {
    await preferDataset(database, datasetId);
    reloadRange();
  };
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
              onValueChange={(id) => void prefer(id)}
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
          </li>
        );
      })}
    </ul>
  );
}

/** The button on the result of an import, and the window with all files that differ. */
export function ConflictReview() {
  return (
    <Dialog.Root>
      <Dialog.Trigger asChild>
        <Button size="sm" variant="secondary">
          {copy.review.open}
        </Button>
      </Dialog.Trigger>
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

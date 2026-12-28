import { useLiveQuery } from 'dexie-react-hooks';
import { CircleHelp, FolderOpen, GitCompareArrows, LoaderCircle, Plus, Trash2 } from 'lucide-react';
import { RadioGroup } from 'radix-ui';
import { useEffect, useState } from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { copy } from '@/copy';
import { MAX_DATASETS } from '@/domain/limits';
import { localDay } from '@/domain/time';
import type { Dataset } from '@/domain/types';
import { database } from '@/storage/database';
import { deleteDataset, showDataset } from '@/storage/repository';
import { reloadFile, reloadView, requestOverlaps, useViewStore } from '@/view/store';
import { ReviewWindow } from './conflict-review';
import { formatCount, formatRange } from './format';
import { RadioOption } from './radio-option';

/** The choice of all files. Ids are hashes, so none is the same. */
const ALL = 'all';

export function DatasetMenu({
  onChooseFile,
  onShowTour,
}: {
  onChooseFile: () => void;
  onShowTour: () => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [isReviewing, setIsReviewing] = useState(false);
  const [doomed, setDoomed] = useState<Dataset | null>(null);
  const datasets = useLiveQuery(() => database.datasets.orderBy('importedAt').reverse().toArray());

  const overlaps = useViewStore((state) => state.overlaps);
  const isUpdating = useViewStore((state) => state.isUpdating);
  const isFull = (datasets?.length ?? 0) >= MAX_DATASETS;
  const canChoose = (datasets?.length ?? 0) > 1;
  useEffect(() => {
    if (isOpen && canChoose && !overlaps) requestOverlaps();
  }, [isOpen, canChoose, overlaps]);
  const shown = datasets?.find(({ isOnly }) => isOnly)?.id ?? ALL;
  const show = async (id: string) => {
    await showDataset(database, id === ALL ? null : id);
    reloadFile();
  };
  const remove = async (dataset: Dataset) => {
    await deleteDataset(database, dataset.id);
    reloadView();
  };

  return (
    <>
      <Popover open={isOpen} onOpenChange={setIsOpen}>
        <PopoverTrigger asChild>
          <Button variant="ghost" size="sm" aria-label={copy.datasets.menu}>
            <FolderOpen />
            <span className="max-sm:hidden">{copy.datasets.menu}</span>
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          className="max-h-(--radix-popover-content-available-height) w-80 max-w-[calc(100vw-2rem)]"
          // The ring of the focus on another file would look like a second choice.
          onOpenAutoFocus={(event) => {
            const checked = (event.target as HTMLElement).querySelector<HTMLElement>(
              '[role=radio][aria-checked=true]',
            );
            if (!checked) return;
            event.preventDefault();
            checked.focus();
          }}
          // The tour takes the focus.
          onCloseAutoFocus={(event) =>
            document.activeElement !== document.body && event.preventDefault()
          }
        >
          <RadioGroup.Root
            aria-label={copy.datasets.choice}
            value={shown}
            onValueChange={(id) => void show(id)}
            className="flex max-h-96 min-h-0 flex-col gap-2 overflow-y-auto overscroll-contain p-0.5"
          >
            {canChoose && (
              <RadioOption value={ALL} name={copy.datasets.all} hint={copy.datasets.allHint} />
            )}
            {datasets?.map((dataset) => {
              const facts = (
                <span className="block text-xs text-muted-foreground tabular-nums">
                  {formatRange({
                    fromDay: localDay(dataset.start, 0),
                    toDay: localDay(dataset.end, 0),
                  })}
                  <span className="block">
                    {copy.datasets.counts(
                      formatCount(dataset.counts.visits),
                      formatCount(dataset.counts.activities),
                    )}
                  </span>
                  {shown === ALL && dataset.days && dataset.days.length > 0 && (
                    <span className="mt-1 block text-foreground">
                      {copy.datasets.days(dataset.days.map(formatRange).join(', '))}
                    </span>
                  )}
                </span>
              );
              return (
                <div key={dataset.id} className="flex items-start gap-1">
                  <div className="min-w-0 flex-1">
                    {canChoose ? (
                      <RadioOption value={dataset.id} name={dataset.fileName} hint={facts} />
                    ) : (
                      <>
                        <p className="truncate font-medium">{dataset.fileName}</p>
                        {facts}
                      </>
                    )}
                  </div>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={copy.datasets.remove(dataset.fileName)}
                    onClick={() => setDoomed(dataset)}
                  >
                    <Trash2 />
                  </Button>
                </div>
              );
            })}
          </RadioGroup.Root>
          {canChoose && isUpdating && (
            <p role="status" className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <LoaderCircle
                aria-hidden
                className="size-3.5 animate-spin motion-reduce:animate-none"
              />
              {copy.updating}
            </p>
          )}
          {shown === ALL && overlaps && overlaps.length > 0 && (
            <Button
              variant="secondary"
              onClick={() => {
                setIsOpen(false);
                setIsReviewing(true);
              }}
            >
              <GitCompareArrows />
              {copy.datasets.review}
            </Button>
          )}
          {isFull && <p className="text-xs text-muted-foreground">{copy.datasets.full}</p>}
          <Button
            variant="secondary"
            disabled={isFull}
            onClick={() => {
              setIsOpen(false);
              onChooseFile();
            }}
          >
            <Plus />
            {copy.datasets.add}
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              setIsOpen(false);
              onShowTour();
            }}
          >
            <CircleHelp />
            {copy.tour.open}
          </Button>
        </PopoverContent>
      </Popover>
      <ReviewWindow isOpen={isReviewing} onOpenChange={setIsReviewing} />
      <AlertDialog open={doomed !== null} onOpenChange={(open) => !open && setDoomed(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="break-all">
              {copy.datasets.confirmTitle(doomed?.fileName ?? '')}
            </AlertDialogTitle>
            <AlertDialogDescription>{copy.datasets.confirmBody}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{copy.datasets.cancel}</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => doomed && void remove(doomed)}>
              {copy.datasets.confirm}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

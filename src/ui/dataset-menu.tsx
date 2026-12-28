import { useLiveQuery } from 'dexie-react-hooks';
import {
  Check,
  CircleHelp,
  FolderOpen,
  GitCompareArrows,
  LoaderCircle,
  Plus,
  Trash2,
} from 'lucide-react';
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
import { localDay } from '@/domain/time';
import type { Dataset } from '@/domain/types';
import { database } from '@/storage/database';
import { deleteDataset, preferDataset } from '@/storage/repository';
import { rankDatasets } from '@/timeline/resolve-timeline';
import { reloadDays, reloadView, requestOverlaps, useViewStore } from '@/view/store';
import { ReviewWindow } from './conflict-review';
import { formatCount, formatRange } from './format';

/** For a file that says something else than another one about the same days: which one counts. */
function Precedence({ winner, onPrefer }: { winner: Dataset | null; onPrefer: () => void }) {
  const isUpdating = useViewStore((state) => state.isUpdating);
  if (!winner)
    return (
      <p role="status" className="mt-1 flex items-center gap-1 text-xs">
        {isUpdating ? (
          <LoaderCircle
            aria-hidden
            className="size-3.5 shrink-0 animate-spin motion-reduce:animate-none"
          />
        ) : (
          <Check aria-hidden className="size-3.5 shrink-0 text-emerald-300" />
        )}
        {isUpdating ? copy.updating : copy.datasets.used}
      </p>
    );
  return (
    <div className="mt-1 flex flex-col items-start gap-1.5">
      <p className="text-xs wrap-anywhere text-muted-foreground">
        {copy.datasets.unused(winner.fileName)}
      </p>
      <Button size="sm" variant="secondary" disabled={isUpdating} onClick={onPrefer}>
        {copy.datasets.prefer}
      </Button>
    </div>
  );
}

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
  const canOverlap = (datasets?.length ?? 0) > 1;
  useEffect(() => {
    if (isOpen && canOverlap && !overlaps) requestOverlaps();
  }, [isOpen, canOverlap, overlaps]);
  const ranked = rankDatasets(datasets ?? []);
  /** The file that counts instead of this one, null when this one counts, or nothing to choose. */
  const winnerOver = ({ id }: Dataset): Dataset | null | undefined => {
    const others = (overlaps ?? []).flatMap(({ ids: [a, b] }) =>
      a === id ? b : b === id ? a : [],
    );
    if (others.length === 0) return undefined;
    const first = ranked.find((each) => each.id === id || others.includes(each.id));
    return first && first.id !== id ? first : null;
  };

  const prefer = async (dataset: Dataset) => {
    await preferDataset(database, dataset.id);
    reloadDays(
      (overlaps ?? []).filter(({ ids }) => ids.includes(dataset.id)).map(({ range }) => range),
    );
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
          className="w-80 max-w-[calc(100vw-2rem)]"
          // The tour takes the focus.
          onCloseAutoFocus={(event) =>
            document.activeElement !== document.body && event.preventDefault()
          }
        >
          <ul className="flex max-h-72 flex-col gap-3 overflow-y-auto">
            {datasets?.map((dataset) => {
              const winner = winnerOver(dataset);
              return (
                <li key={dataset.id} className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{dataset.fileName}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatRange({
                        fromDay: localDay(dataset.start, 0),
                        toDay: localDay(dataset.end, 0),
                      })}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {copy.datasets.counts(
                        formatCount(dataset.counts.visits),
                        formatCount(dataset.counts.activities),
                      )}
                    </p>
                    {dataset.days && dataset.days.length > 0 && (
                      <p className="mt-1 text-xs">
                        {copy.datasets.days(dataset.days.map(formatRange).join(', '))}
                      </p>
                    )}
                    {winner !== undefined && (
                      <Precedence winner={winner} onPrefer={() => void prefer(dataset)} />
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
                </li>
              );
            })}
          </ul>
          {overlaps && overlaps.length > 0 && (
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
          <Button
            variant="secondary"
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

import { useLiveQuery } from 'dexie-react-hooks';
import { CircleHelp, FolderOpen, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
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
import { deleteDataset } from '@/storage/repository';
import { reloadView } from '@/view/store';
import { formatCount, formatRange } from './format';

export function DatasetMenu({
  onChooseFile,
  onShowTour,
}: {
  onChooseFile: () => void;
  onShowTour: () => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [doomed, setDoomed] = useState<Dataset | null>(null);
  const datasets = useLiveQuery(() => database.datasets.orderBy('importedAt').reverse().toArray());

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
            {datasets?.map((dataset) => (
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
            ))}
          </ul>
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

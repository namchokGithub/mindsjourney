import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { copy } from '@/copy';
import { cn } from '@/lib/utils';
import { Mascot } from './mascot';
import { useTourStore } from './tour-store';

/** The logo above the player. A click asks whether to show the tour again. */
export function TourGuide({ className, onAccept }: { className?: string; onAccept: () => void }) {
  // During the tour the logo stands on its card.
  const isTouring = useTourStore((state) => state.step !== null);
  if (isTouring) return null;
  return (
    <AlertDialog>
      <AlertDialogTrigger
        data-over-globe
        aria-label={copy.tour.again.open}
        className={cn(
          'cursor-pointer rounded-full outline-ring transition-transform duration-200 hover:scale-110 focus-visible:outline-2 active:scale-95 motion-reduce:transition-none',
          className,
        )}
      >
        <Mascot className="size-full" />
      </AlertDialogTrigger>
      <AlertDialogContent>
        <Mascot className="-my-2 size-24 justify-self-center" />
        <AlertDialogHeader className="place-items-center! text-center!">
          <AlertDialogTitle>{copy.tour.again.title}</AlertDialogTitle>
          <AlertDialogDescription>{copy.tour.again.body}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{copy.tour.again.cancel}</AlertDialogCancel>
          <AlertDialogAction onClick={onAccept}>{copy.tour.again.confirm}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

import { Button } from '@/components/ui/button';
import { copy } from '@/copy';
import { createSavedChoice } from '@/globe/saved-choice';
import { useImportStore } from '@/import/store';
import { setHiding, useViewStore } from '@/view/store';
import { formatRadius } from './format';
import { useTourStore } from './tour-store';

const { useChoice, choose } = createSavedChoice('mindsjourney.hide-notice', ['new', 'seen']);

/** Tells once why the routes stop near home. It waits for the tour and the result of the import. */
export function HideNotice() {
  const isNew = useChoice((state) => state.name) === 'new';
  const isHidden = useViewStore(({ view }) => view?.isHiding && view.hiddenCircles.length > 0);
  const radius = useViewStore((state) => formatRadius(state.hiddenRadiusKm));
  const isBusy = useImportStore(({ state }) => state.status !== 'idle');
  const isTouring = useTourStore(({ step }) => step !== null);
  if (!isNew || !isHidden || isBusy || isTouring) return null;
  return (
    <div
      role="status"
      className="panel absolute top-[calc(var(--edge-top)+4rem)] right-(--edge-right) left-(--edge-left) z-30 mx-auto flex max-w-sm flex-col gap-3 p-3 text-sm"
    >
      <p>{copy.hide.notice(radius)}</p>
      <div className="flex justify-end gap-2">
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            choose('seen');
            setHiding(false);
          }}
        >
          {copy.hide.show}
        </Button>
        <Button size="sm" onClick={() => choose('seen')}>
          {copy.hide.keep}
        </Button>
      </div>
    </div>
  );
}

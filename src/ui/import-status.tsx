import { CircleAlert, CircleCheck, X } from 'lucide-react';
import { useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { copy } from '@/copy';
import { dismissImport, type ImportState, useImportStore } from '@/import/store';
import { formatCount } from './format';

function Message({ state }: { state: Exclude<ImportState, { status: 'idle' }> }) {
  if (state.status === 'reading') {
    const percent = Math.round((state.bytesRead / Math.max(1, state.totalBytes)) * 100);
    return (
      <>
        <p className="truncate">{copy.import.reading(state.fileName)}</p>
        <Progress
          value={percent}
          aria-label={copy.import.reading(state.fileName)}
          className="mt-2"
        />
      </>
    );
  }
  if (state.status === 'saving') return <p>{copy.import.saving}</p>;
  if (state.status === 'failed') {
    return (
      <>
        <p className="truncate font-medium">{state.fileName}</p>
        <p className="mt-0.5 text-muted-foreground">{copy.import.failed[state.reason]}</p>
      </>
    );
  }
  const { dataset, alreadyImported, added } = state.result;
  if (alreadyImported) return <p>{copy.import.duplicate}</p>;
  const { visits, activities, skipped } = dataset.counts;
  return (
    <>
      <p>{copy.import.done(formatCount(visits), formatCount(activities))}</p>
      {added < state.result.total && (
        <p className="mt-0.5 text-muted-foreground">
          {copy.import.overlap(formatCount(state.result.total - added))}
        </p>
      )}
      {skipped > 0 && (
        <p className="mt-0.5 text-muted-foreground">{copy.import.skipped(formatCount(skipped))}</p>
      )}
    </>
  );
}

const DONE_VISIBLE_MS = 8000;

export function ImportStatus() {
  const state = useImportStore((store) => store.state);

  useEffect(() => {
    if (state.status !== 'done') return;
    const timer = window.setTimeout(dismissImport, DONE_VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, [state]);

  const isBusy = state.status === 'reading' || state.status === 'saving';
  return (
    <div
      role="status"
      className="pointer-events-none absolute top-[calc(var(--edge-top)+4rem)] right-(--edge-right) left-(--edge-left) z-30 flex justify-center"
    >
      {state.status !== 'idle' && (
        <div className="panel pointer-events-auto flex w-full max-w-sm items-start gap-3 p-3 text-sm">
          {state.status === 'done' && (
            <CircleCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-emerald-300" />
          )}
          {state.status === 'failed' && (
            <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-amber-300" />
          )}
          <div className="min-w-0 flex-1">
            <Message state={state} />
          </div>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={isBusy ? copy.import.cancel : copy.import.dismiss}
            onClick={dismissImport}
          >
            <X />
          </Button>
        </div>
      )}
    </div>
  );
}

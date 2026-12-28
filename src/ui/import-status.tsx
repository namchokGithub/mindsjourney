import { CircleAlert, CircleCheck, X } from 'lucide-react';
import { useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { copy } from '@/copy';
import { dismissImport, type ImportState, useImportStore } from '@/import/store';
import type { SaveResult } from '@/storage/repository';
import { formatCount } from './format';

/** The question about a conflict has a window of its own. */
type VisibleState = Exclude<ImportState, { status: 'idle' | 'choosing' }>;

function Result({ result }: { result: SaveResult }) {
  const { dataset, alreadyImported, added, total } = result;
  if (alreadyImported) return <p>{copy.import.duplicate}</p>;
  const { visits, activities, skipped } = dataset.counts;
  return (
    <>
      <p>{copy.import.done(formatCount(visits), formatCount(activities))}</p>
      {added < total && (
        <p className="mt-0.5 text-muted-foreground">
          {copy.import.overlap(formatCount(total - added))}
        </p>
      )}
      {skipped > 0 && (
        <p className="mt-0.5 text-muted-foreground">{copy.import.skipped(formatCount(skipped))}</p>
      )}
    </>
  );
}

function Message({ state }: { state: VisibleState }) {
  if (state.status === 'done') {
    const { results, failures } = state;
    if (results.length === 1 && failures.length === 0) return <Result result={results[0]} />;
    return (
      <ul className="flex max-h-[40dvh] flex-col gap-2.5 overflow-y-auto">
        {results.map((result) => (
          <li key={result.dataset.id}>
            <p className="truncate font-medium">{result.dataset.fileName}</p>
            <Result result={result} />
          </li>
        ))}
        {failures.map(({ fileName, reason }, i) => (
          <li key={i}>
            <p className="truncate font-medium">{fileName}</p>
            <p className="mt-0.5 text-muted-foreground">{copy.import.failed[reason]}</p>
          </li>
        ))}
      </ul>
    );
  }
  const place = state.count > 1 && (
    <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
      {copy.import.place(state.position, state.count)}
    </p>
  );
  if (state.status === 'saving')
    return (
      <>
        <p>{copy.import.saving}</p>
        {place}
      </>
    );
  const percent = Math.round((state.bytesRead / Math.max(1, state.totalBytes)) * 100);
  return (
    <>
      <p className="truncate">{copy.import.reading(state.fileName)}</p>
      {place}
      <Progress value={percent} aria-label={copy.import.reading(state.fileName)} className="mt-2" />
    </>
  );
}

const DONE_VISIBLE_MS = 8000;

export function ImportStatus() {
  const state = useImportStore((store) => store.state);

  useEffect(() => {
    // A failure stays until the user has read it.
    if (state.status !== 'done' || state.failures.length > 0) return;
    const timer = window.setTimeout(dismissImport, DONE_VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, [state]);

  const hasFailed = state.status === 'done' && state.failures.length > 0;
  const isBusy = state.status === 'reading' || state.status === 'saving';
  return (
    <div
      role="status"
      className="pointer-events-none absolute top-[calc(var(--edge-top)+4rem)] right-(--edge-right) left-(--edge-left) z-30 flex justify-center"
    >
      {state.status !== 'idle' && state.status !== 'choosing' && (
        <div className="panel pointer-events-auto flex w-full max-w-sm items-start gap-3 p-3 text-sm">
          {state.status === 'done' && !hasFailed && (
            <CircleCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-emerald-300" />
          )}
          {hasFailed && (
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

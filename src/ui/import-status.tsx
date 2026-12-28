import { CircleAlert, CircleCheck, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { copy } from '@/copy';
import { localDay } from '@/domain/time';
import type { ImportResult } from '@/import/messages';
import { dismissImport, type ImportState, useImportStore } from '@/import/store';
import { cn } from '@/lib/utils';
import { ConflictReview } from './conflict-review';
import { formatCount, formatDate } from './format';
import { useTourStore } from './tour-store';

/** The question about a conflict has a window of its own. */
type VisibleState = Exclude<ImportState, { status: 'idle' | 'choosing' }>;

type Row = { name: string; count: number; isGain?: boolean };

function Rows({ rows }: { rows: Row[] }) {
  return rows.map(({ name, count, isGain }) => (
    <div key={name} className="flex justify-between gap-4">
      <dt className="text-muted-foreground">{name}</dt>
      <dd
        className={cn(
          'font-medium tabular-nums',
          count === 0 && 'text-muted-foreground',
          isGain && count > 0 && 'text-emerald-300',
        )}
      >
        {isGain && count > 0 && '+'}
        {formatCount(count)}
      </dd>
    </div>
  ));
}

function FileHeader({
  fileName,
  text,
  hasFailed,
}: {
  fileName: string;
  text: string;
  hasFailed?: boolean;
}) {
  const Icon = hasFailed ? CircleAlert : CircleCheck;
  return (
    <div className="flex items-start gap-2.5">
      <Icon
        aria-hidden
        className={cn('mt-0.5 size-4 shrink-0', hasFailed ? 'text-amber-300' : 'text-emerald-300')}
      />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{fileName}</p>
        <p className="text-muted-foreground">{text}</p>
      </div>
    </div>
  );
}

function Result({ result }: { result: ImportResult }) {
  const { dataset, alreadyImported, summary } = result;
  const { importedAt, counts } = dataset;
  const { rows } = copy.import;
  return (
    <>
      <FileHeader
        fileName={dataset.fileName}
        text={alreadyImported ? copy.import.duplicate : copy.import.done}
      />
      {!alreadyImported && (
        <dl className="mt-2.5 flex flex-col gap-1.5 border-t border-border pt-2.5">
          <Rows
            rows={[
              { name: rows.newTrips, count: summary.newTrips, isGain: true },
              { name: rows.updatedTrips, count: summary.updatedTrips },
              { name: rows.duplicates, count: summary.duplicates },
              { name: rows.newPlaces, count: summary.newPlaces, isGain: true },
              ...(counts.skipped > 0 ? [{ name: rows.unreadable, count: counts.skipped }] : []),
            ]}
          />
          {summary.conflicts > 0 && (
            <div className="flex items-center justify-between gap-4">
              <dt className="text-amber-300">{rows.conflicts}</dt>
              <dd className="flex items-center gap-3 font-medium tabular-nums">
                {formatCount(summary.conflicts)}
                <ConflictReview />
              </dd>
            </div>
          )}
        </dl>
      )}
      <p className="mt-2 text-xs text-muted-foreground">
        {copy.import.last(
          formatDate(localDay(importedAt, -new Date(importedAt).getTimezoneOffset())),
        )}
      </p>
    </>
  );
}

function Message({ state }: { state: VisibleState }) {
  if (state.status === 'done')
    return (
      <ul className="flex max-h-[50dvh] flex-col gap-4 overflow-y-auto overscroll-contain">
        {/* The same file can come twice. */}
        {state.results.map((result, i) => (
          <li key={i}>
            <Result result={result} />
          </li>
        ))}
        {state.failures.map(({ fileName, reason }, i) => (
          <li key={i}>
            <FileHeader fileName={fileName} text={copy.import.failed[reason]} hasFailed />
          </li>
        ))}
      </ul>
    );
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

export function ImportStatus() {
  const state = useImportStore((store) => store.state);
  // The tour of the first journey needs the globe, so the result comes after it.
  const isWaiting = useTourStore(({ step }) => step !== null) && state.status === 'done';
  const isBusy = state.status === 'reading' || state.status === 'saving';
  return (
    <div
      role="status"
      className="pointer-events-none absolute top-[calc(var(--edge-top)+4rem)] right-(--edge-right) left-(--edge-left) z-30 flex justify-center"
    >
      {state.status !== 'idle' && state.status !== 'choosing' && !isWaiting && (
        <div className="panel pointer-events-auto flex w-full max-w-sm items-start gap-3 p-3 text-sm">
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

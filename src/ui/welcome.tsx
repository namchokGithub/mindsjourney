import { FileUp, LoaderCircle, LockKeyhole } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { copy } from '@/copy';
import { useImportStore } from '@/import/store';
import { useViewStore } from '@/view/store';
import { ExportGuide } from './export-guide';
import { Mascot } from './mascot';

export function Welcome({
  onChooseFile,
  onSample,
}: {
  onChooseFile: () => void;
  onSample: () => Promise<void>;
}) {
  const importStatus = useImportStore(({ state }) => state.status);
  const isUpdating = useViewStore((state) => state.isUpdating);
  const [isFetching, setIsFetching] = useState(false);
  const [hasChosenSample, setHasChosenSample] = useState(false);
  const isBusy =
    isFetching || isUpdating || importStatus === 'reading' || importStatus === 'saving';
  const handleSample = async () => {
    setHasChosenSample(true);
    setIsFetching(true);
    await onSample();
    setIsFetching(false);
  };
  return (
    <main className="pointer-events-none absolute inset-0 z-10 flex items-end-safe justify-center overflow-y-auto pt-(--page) pr-[max(var(--page),env(safe-area-inset-right))] pb-[max(var(--page),env(safe-area-inset-bottom))] pl-[max(var(--page),env(safe-area-inset-left),50vw-44rem)] [--page:1rem] sm:items-center-safe sm:justify-start sm:[--page:3rem] lg:[--page:5rem] short:[--page:1rem]">
      <div className="pointer-events-auto flex w-full max-w-md flex-col gap-5">
        {/* The figure has space around it for the vehicles, so pull it to the edge of the text. */}
        <Mascot className="-mb-5 -ml-4 size-32 sm:-mb-8 sm:-ml-7 sm:size-56 short:-mt-4 short:-mb-5 short:-ml-4 short:size-28" />
        <h1 className="text-4xl leading-[1.05] font-semibold tracking-tight text-balance sm:text-6xl short:text-4xl">
          {copy.empty.title}
        </h1>
        <p className="text-base text-pretty text-foreground/80 sm:text-lg short:text-base">
          {copy.empty.body}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Button size="lg" onClick={onChooseFile}>
            <FileUp />
            {copy.empty.choose}
          </Button>
          <Button
            size="lg"
            variant="secondary"
            disabled={isBusy}
            aria-busy={isBusy && hasChosenSample}
            onClick={() => void handleSample()}
          >
            {isBusy && hasChosenSample && (
              <LoaderCircle className="animate-spin motion-reduce:animate-none" />
            )}
            {copy.empty.sample}
          </Button>
          <span className="hidden text-sm text-muted-foreground sm:inline">{copy.empty.drop}</span>
        </div>
        <p className="flex items-center gap-2 text-sm text-foreground/80">
          <LockKeyhole aria-hidden className="size-4 shrink-0" />
          {copy.empty.privacy}
        </p>
        <ExportGuide onChooseFile={onChooseFile} />
      </div>
    </main>
  );
}

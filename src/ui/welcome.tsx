import { ChevronDown, FileUp, LoaderCircle, LockKeyhole } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { copy } from '@/copy';
import { useImportStore } from '@/import/store';
import { useViewStore } from '@/view/store';
import { AppInfo } from './app-info';
import { ExportGuide } from './export-guide';
import { Mascot } from './mascot';
import { SAMPLES, type SampleName } from './use-file-import';

const SAMPLE_NAMES = Object.keys(SAMPLES) as SampleName[];

export function Welcome({
  onChooseFile,
  onSample,
}: {
  onChooseFile: () => void;
  onSample: (name: SampleName) => Promise<void>;
}) {
  const importStatus = useImportStore(({ state }) => state.status);
  const isUpdating = useViewStore((state) => state.isUpdating);
  const [isFetching, setIsFetching] = useState(false);
  const [isChoosing, setIsChoosing] = useState(false);
  const [hasChosenSample, setHasChosenSample] = useState(false);
  const isBusy = isFetching || isUpdating || (importStatus !== 'idle' && importStatus !== 'done');
  const handleSample = async (name: SampleName) => {
    setIsChoosing(false);
    setHasChosenSample(true);
    setIsFetching(true);
    await onSample(name);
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
          <Popover open={isChoosing} onOpenChange={setIsChoosing}>
            <PopoverTrigger asChild>
              <Button
                size="lg"
                variant="secondary"
                disabled={isBusy}
                aria-busy={isBusy && hasChosenSample}
              >
                {copy.empty.sample}
                {isBusy && hasChosenSample ? (
                  <LoaderCircle className="animate-spin motion-reduce:animate-none" />
                ) : (
                  <ChevronDown aria-hidden />
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent
              align="start"
              aria-label={copy.empty.sample}
              className="max-h-(--radix-popover-content-available-height) w-80 max-w-[calc(100vw-2rem)] gap-1 overflow-y-auto p-1.5"
            >
              {SAMPLE_NAMES.map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => void handleSample(name)}
                  className="cursor-pointer rounded-md p-2.5 text-left outline-none hover:bg-white/8 focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="block font-medium">{copy.empty.samples[name].name}</span>
                  <span className="block text-xs text-pretty text-muted-foreground">
                    {copy.empty.samples[name].hint}
                  </span>
                </button>
              ))}
            </PopoverContent>
          </Popover>
          <span className="hidden text-sm text-muted-foreground sm:inline">{copy.empty.drop}</span>
        </div>
        <p className="flex items-center gap-2 text-sm text-foreground/80">
          <LockKeyhole aria-hidden className="size-4 shrink-0" />
          {copy.empty.privacy}
        </p>
        <ExportGuide onChooseFile={onChooseFile} />
        <AppInfo className="-ml-1.5" />
      </div>
    </main>
  );
}

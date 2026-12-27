import { ChevronDown, FileUp, LockKeyhole } from 'lucide-react';
import { Collapsible } from 'radix-ui';
import { Button } from '@/components/ui/button';
import { copy } from '@/copy';

export function Welcome({
  onChooseFile,
  onSample,
}: {
  onChooseFile: () => void;
  onSample: () => void;
}) {
  return (
    <main className="pointer-events-none absolute inset-0 z-10 flex items-end justify-center overflow-y-auto p-4 sm:items-center sm:justify-start sm:p-12 lg:p-20">
      <div className="pointer-events-auto flex w-full max-w-md flex-col gap-5">
        <h1 className="text-4xl leading-[1.05] font-semibold tracking-tight text-balance sm:text-6xl">
          {copy.empty.title}
        </h1>
        <p className="text-base text-pretty text-foreground/80 sm:text-lg">{copy.empty.body}</p>
        <div className="flex flex-wrap items-center gap-3">
          <Button size="lg" onClick={onChooseFile}>
            <FileUp />
            {copy.empty.choose}
          </Button>
          <Button size="lg" variant="secondary" onClick={onSample}>
            {copy.empty.sample}
          </Button>
          <span className="hidden text-sm text-muted-foreground sm:inline">{copy.empty.drop}</span>
        </div>
        <p className="flex items-center gap-2 text-sm text-foreground/80">
          <LockKeyhole aria-hidden className="size-4 shrink-0" />
          {copy.empty.privacy}
        </p>
        <Collapsible.Root className="text-sm text-muted-foreground">
          <Collapsible.Trigger className="group flex w-fit cursor-pointer items-center gap-1.5 rounded-sm text-foreground/80 outline-ring hover:text-foreground focus-visible:outline-2 pointer-coarse:min-h-11">
            {copy.empty.howTo}
            <ChevronDown
              aria-hidden
              className="size-4 transition-transform group-data-[state=open]:rotate-180 motion-reduce:transition-none"
            />
          </Collapsible.Trigger>
          <Collapsible.Content>
            <p className="mt-2">{copy.empty.android}</p>
            <p className="mt-2">{copy.empty.ios}</p>
          </Collapsible.Content>
        </Collapsible.Root>
      </div>
    </main>
  );
}

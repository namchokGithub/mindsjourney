import { ChevronRight, CircleHelp, ExternalLink, FileUp, X } from 'lucide-react';
import { Dialog, Tabs } from 'radix-ui';
import { Fragment } from 'react';
import { Button } from '@/components/ui/button';
import { copy } from '@/copy';

const PHONES = ['android', 'ios'] as const;

/** Opens on the steps for this phone. On a computer the person chooses. */
const ownPhone = () => (/iPhone|iPad|iPod/.test(navigator.userAgent) ? 'ios' : 'android');

/** The menus to go through, one after another. */
function MenuPath({ names }: { names: readonly string[] }) {
  return (
    <span className="mt-1 flex flex-wrap items-center gap-x-1 gap-y-1.5">
      {names.map((name, index) => (
        <Fragment key={name}>
          {index > 0 && <ChevronRight aria-hidden className="size-3.5 text-muted-foreground" />}
          <span className="rounded-md bg-secondary px-2 py-0.5 font-medium text-foreground">
            {name}
          </span>
        </Fragment>
      ))}
    </span>
  );
}

function Steps({ phone }: { phone: (typeof PHONES)[number] }) {
  const { steps, off } = copy.exportGuide[phone];
  return (
    <>
      <ol className="flex flex-col gap-4">
        {steps.map(({ text, path }, index) => (
          <li key={text} className="flex gap-3">
            <span
              aria-hidden
              className="grid size-6 shrink-0 place-items-center rounded-full bg-primary/15 text-xs font-semibold text-primary tabular-nums"
            >
              {index + 1}
            </span>
            <div className="min-w-0 pt-0.5">
              {text}
              {path && <MenuPath names={path} />}
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-5 flex gap-2.5 rounded-lg bg-muted/50 p-3 text-muted-foreground">
        <CircleHelp aria-hidden className="mt-0.5 size-4 shrink-0" />
        <div className="min-w-0">
          <p className="font-medium text-foreground">{copy.exportGuide.offTitle}</p>
          <p className="mt-1">{off}</p>
        </div>
      </div>
    </>
  );
}

/** The button on the welcome screen, and the window with the steps for each phone. */
export function ExportGuide({ onChooseFile }: { onChooseFile: () => void }) {
  return (
    <Dialog.Root>
      <Dialog.Trigger className="flex w-fit cursor-pointer items-center gap-1.5 rounded-sm text-sm text-foreground/80 underline-offset-4 outline-ring hover:text-foreground hover:underline focus-visible:outline-2 pointer-coarse:min-h-11">
        <CircleHelp aria-hidden className="size-4" />
        {copy.exportGuide.title}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 animate-in bg-black/50 fade-in-0 motion-reduce:animate-none" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 animate-in flex-col rounded-xl bg-popover text-sm text-popover-foreground ring-1 ring-foreground/10 outline-none fade-in-0 zoom-in-95 motion-reduce:animate-none">
          <div className="flex items-start gap-3 p-4 pb-3 sm:px-5">
            <div className="flex-1">
              <Dialog.Title className="text-base font-semibold">
                {copy.exportGuide.title}
              </Dialog.Title>
              <Dialog.Description className="mt-1 text-muted-foreground short:sr-only">
                {copy.exportGuide.body}
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <Button size="icon-sm" variant="ghost" aria-label={copy.exportGuide.close}>
                <X />
              </Button>
            </Dialog.Close>
          </div>
          <Tabs.Root defaultValue={ownPhone()} className="flex min-h-0 flex-col">
            <Tabs.List
              aria-label={copy.exportGuide.phone}
              className="mx-4 grid shrink-0 grid-cols-2 gap-1 rounded-lg bg-muted p-1 sm:mx-5"
            >
              {PHONES.map((phone) => (
                <Tabs.Trigger
                  key={phone}
                  value={phone}
                  className="cursor-pointer rounded-md py-1.5 font-medium text-muted-foreground outline-ring hover:text-foreground focus-visible:outline-2 data-[state=active]:bg-background data-[state=active]:text-foreground pointer-coarse:min-h-11"
                >
                  {copy.exportGuide[phone].name}
                </Tabs.Trigger>
              ))}
            </Tabs.List>
            {/* Both lists take the same space, so the window keeps its size between the tabs. */}
            <div className="grid min-h-0 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">
              {PHONES.map((phone) => (
                <Tabs.Content
                  key={phone}
                  value={phone}
                  forceMount
                  className="col-start-1 row-start-1 min-w-0 rounded-sm outline-ring focus-visible:outline-2 data-[state=inactive]:invisible"
                >
                  <Steps phone={phone} />
                </Tabs.Content>
              ))}
            </div>
          </Tabs.Root>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border p-4 sm:px-5 short:py-2.5">
            <a
              href="https://support.google.com/maps/answer/6258979"
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1.5 rounded-sm text-muted-foreground underline-offset-4 outline-ring hover:text-foreground hover:underline focus-visible:outline-2 pointer-coarse:min-h-11"
            >
              {copy.exportGuide.help}
              <ExternalLink aria-hidden className="size-3.5" />
            </a>
            <Dialog.Close asChild>
              <Button onClick={onChooseFile}>
                <FileUp />
                {copy.empty.choose}
              </Button>
            </Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

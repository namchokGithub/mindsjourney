import { ShieldAlert, ShieldCheck, X } from 'lucide-react';
import { Dialog, Tabs } from 'radix-ui';
import { type ReactNode, useDeferredValue, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { copy } from '@/copy';
import { MINUTE_MS, dayToIso, localDay } from '@/domain/time';
import type { DayRange } from '@/domain/types';
import { MODE_COLORS } from '@/globe/palette';
import { cn } from '@/lib/utils';
import {
  type CardOptions,
  type Coloring,
  GRADIENTS,
  LINE_COLORS,
  type Look,
  type Ratio,
  STYLE_LOOKS,
  type StyleName,
  TIME_COLORS,
  TONES,
} from '@/share/card';
import { type CardFacts, FIGURE_NAMES, type FigureName } from '@/share/facts';
import { hidePlaces } from '@/share/hide-places';
import type { SharedCard } from '@/share/link';
import { type Outlines, loadOutlines } from '@/share/outlines';
import { computeFigures, findBusiestPlace, selectSubject } from '@/share/route';
import { readShareSalt } from '@/share/salt';
import { readCardFiles, toSvg } from '@/share/svg';
import type { TripRange } from '@/view/store';
import type { JourneyItem, JourneyView } from '@/view/types';
import { CardCanvas, type CardHandle } from './card-canvas';
import { describeCard } from './card-texts';
import { LinkPanel } from './link-panel';
import { RangePicker } from './range-picker';
import { ShareMenu } from './share-menu';
import {
  AreaPicker,
  BackgroundTool,
  NumbersTool,
  RouteTool,
  SizeTool,
  StyleTool,
  TOOL_NAMES,
  ToolLabel,
  type ToolName,
} from './share-tools';
import { Switch } from './switch';

const MINUTES_PER_DAY = 1440;
/** The others are always 1 or 0 for a single trip. */
const TRIP_FIGURES: readonly FigureName[] = ['distance', 'time'];

function findFacts(view: JourneyView, items: JourneyItem[], isTrip: boolean): CardFacts {
  const figures = computeFigures(view, items);
  const values: Record<FigureName, number> = {
    ...figures,
    distance: Math.round(figures.meters),
    time: Math.round(figures.milliseconds / MINUTE_MS),
  };
  const legs = items.filter((item) => item.kind === 'leg');
  const [first, last] = [legs[0], legs[legs.length - 1]];
  const days = isTrip
    ? {
        fromDay: localDay(first.start, first.utcOffsetMinutes),
        toDay: localDay(last.end, last.utcOffsetMinutes),
      }
    : view.range;
  const minuteOf = (time: number, utcOffsetMinutes: number) =>
    (Math.floor(time / MINUTE_MS) + utcOffsetMinutes) % MINUTES_PER_DAY;
  return {
    days,
    clock:
      first && days.fromDay === days.toDay
        ? {
            start: minuteOf(first.start, first.utcOffsetMinutes),
            end: minuteOf(last.end, last.utcOffsetMinutes),
          }
        : null,
    figures: (isTrip ? TRIP_FIGURES : FIGURE_NAMES).map((name) => ({ name, value: values[name] })),
  };
}

/** The light behind the card has the colors of the card. */
function StageGlow({ look }: { look: Look }) {
  const { tone, coloring, lineColor, gradient } = look;
  const accents: Record<Coloring, string> = {
    single: LINE_COLORS[lineColor] ?? TONES[tone].end,
    gradient: GRADIENTS[gradient][0],
    mode: MODE_COLORS.car,
    time: TIME_COLORS[2],
  };
  const light =
    'absolute size-[70vmax] rounded-full blur-3xl transition-colors duration-700 motion-reduce:transition-none';
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <div
        className={cn(light, '-top-1/3 -left-1/4 opacity-25')}
        style={{ backgroundColor: TONES[tone].end }}
      />
      <div
        className={cn(light, '-right-1/4 -bottom-1/3 opacity-15')}
        style={{ backgroundColor: accents[coloring] }}
      />
    </div>
  );
}

/** Makes a picture of the routes. Nothing leaves the device until the user shares the file. */
export default function ShareEditor({
  view,
  extent,
  trip,
  onClose,
}: {
  view: JourneyView;
  extent: DayRange;
  trip: TripRange | null;
  onClose: () => void;
}) {
  const [style, setStyle] = useState<StyleName>('minimal');
  const [look, setLook] = useState<Look>(STYLE_LOOKS.minimal);
  const change = (changes: Partial<Look>) => setLook({ ...look, ...changes });
  const [ratio, setRatio] = useState<Ratio>('4:5');
  const [isBusiestOnly, setIsBusiestOnly] = useState(false);
  const [isHiding, setIsHiding] = useState(true);
  const [hasOutlines, setHasOutlines] = useState(false);
  const [outlines, setOutlines] = useState<Outlines | null>(null);
  const [chosen, setChosen] = useState<FigureName[]>(
    trip ? ['distance', 'time'] : ['distance', 'trips', 'places', 'days'],
  );
  const [problem, setProblem] = useState<string | null>(null);
  const card = useRef<CardHandle>(null);
  const [outlinesFailed, setOutlinesFailed] = useState(false);
  const [tool, setTool] = useState<ToolName>('style');
  const [salt] = useState(readShareSalt);

  const busiest = useMemo(() => (trip ? null : findBusiestPlace(view.places)), [view, trip]);
  const around = isBusiestOnly && busiest ? busiest.at : null;
  const whole = useMemo(() => selectSubject(view, { trip, around }), [view, trip, around]);
  const hidden = useMemo(() => hidePlaces(whole, view.privatePlaces, salt), [whole, view, salt]);
  const subject = isHiding ? hidden : whole;
  const isTrip = trip !== null;
  const allFacts = useMemo(() => findFacts(view, whole.items, isTrip), [view, whole, isTrip]);
  const facts = useMemo(
    () => ({ ...allFacts, figures: allFacts.figures.filter(({ name }) => chosen.includes(name)) }),
    [allFacts, chosen],
  );
  const texts = useMemo(() => describeCard(facts), [facts]);
  const figures = useMemo(() => {
    const { figures } = describeCard(allFacts);
    return allFacts.figures.map(({ name }, i) => ({ name, ...figures[i] }));
  }, [allFacts]);
  // The card itself comes first. The small ones follow when there is time.
  const thumbnailDrawing = useDeferredValue(subject);
  const options = useMemo(
    (): CardOptions => ({
      ...look,
      style,
      ratio,
      outlines: hasOutlines ? outlines : null,
      watermark: copy.appName,
    }),
    [look, style, ratio, hasOutlines, outlines],
  );
  // A link holds real coordinates and nobody can take it back, so it always hides home and work.
  const shared = useMemo(
    (): SharedCard => ({ isTrip, style, look, ratio, hasOutlines, facts, drawing: hidden }),
    [isTrip, style, look, ratio, hasOutlines, facts, hidden],
  );

  const makeSvg = async () =>
    new Blob([toSvg(card.current!.card, await readCardFiles())], { type: 'image/svg+xml' });
  const makePng = () =>
    new Promise<Blob>((resolve, reject) =>
      card.current!.canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('The canvas gave no picture'))),
        'image/png',
      ),
    );
  const makeFile = async (format: 'png' | 'svg'): Promise<File> => {
    const blob = await (format === 'svg' ? makeSvg() : makePng());
    const { fromDay, toDay } = view.range;
    const dates = trip ? 'trip' : [...new Set([dayToIso(fromDay), dayToIso(toDay)])].join('-to-');
    return new File([blob], `mindsjourney-${dates}.${format}`, { type: blob.type });
  };
  const download = async (format: 'png' | 'svg') => {
    setProblem(null);
    try {
      const file = await makeFile(format);
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = file.name;
      link.click();
      // Safari reads the file only after the click has returned.
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      setProblem(copy.share.saveFailed);
    }
  };
  const send = async () => {
    setProblem(null);
    try {
      await navigator.share({ files: [await makeFile('png')] });
    } catch (error) {
      // The user closed the menu of the device.
      if (error instanceof DOMException && error.name === 'AbortError') return;
      setProblem(copy.share.failed);
    }
  };
  const [canSend] = useState(
    () =>
      navigator.canShare?.({ files: [new File([], 'card.png', { type: 'image/png' })] }) ?? false,
  );

  const chooseStyle = (name: StyleName) => {
    setStyle(name);
    setLook(STYLE_LOOKS[name]);
  };
  const toggleOutlines = (isOn: boolean) => {
    setOutlinesFailed(false);
    setHasOutlines(isOn);
    if (!isOn || outlines) return;
    loadOutlines().then(
      (loaded) => setOutlines(() => loaded),
      () => {
        setHasOutlines(false);
        setOutlinesFailed(true);
      },
    );
  };
  const isEmpty = subject.lines.length === 0;
  const emptyText = whole.lines.length > 0 ? copy.share.allHidden : copy.share.empty;
  const subtitle = trip ? copy.share.trip(texts.title) : copy.share.range(texts.title);
  const privacy = !isHiding ? 'exposed' : view.privatePlaces.length === 0 ? 'unknown' : 'hidden';
  const hideHint = {
    exposed: copy.share.exposed,
    unknown: copy.share.hide.unknown,
    hidden: copy.share.hide.hint,
  }[privacy];
  const isSafe = privacy === 'hidden';
  const PrivacyIcon = isSafe ? ShieldCheck : ShieldAlert;

  const trays: Record<ToolName, ReactNode> = {
    style: (
      <StyleTool
        current={style}
        ratio={ratio}
        drawing={thumbnailDrawing}
        isTrip={isTrip}
        texts={texts}
        outlines={options.outlines}
        onChoose={chooseStyle}
      />
    ),
    route: <RouteTool look={look} onChange={change} />,
    background: (
      <BackgroundTool
        look={look}
        onChange={change}
        hasOutlines={hasOutlines}
        onOutlinesChange={toggleOutlines}
      />
    ),
    numbers: <NumbersTool figures={figures} chosen={chosen} onChange={setChosen} />,
    size: <SizeTool current={ratio} onChoose={setRatio} />,
    journey: (
      <>
        {!trip && (
          <div className="flex max-w-full flex-wrap items-center justify-center gap-2">
            <div className="flex rounded-full bg-white/8 px-1.5 py-1">
              <RangePicker range={view.range} extent={extent} />
            </div>
            {busiest && (
              <AreaPicker
                city={busiest.nearestCity}
                isBusiestOnly={isBusiestOnly}
                onChange={setIsBusiestOnly}
              />
            )}
          </div>
        )}
        {isBusiestOnly && (
          <p className="max-w-md text-center text-xs text-muted-foreground">
            {copy.share.areaHint}
          </p>
        )}
        <div className="w-full max-w-md">
          <Switch
            text={{ name: copy.share.hide.name, hint: hideHint }}
            isOn={isHiding}
            onChange={setIsHiding}
          />
        </div>
      </>
    ),
  };

  return (
    <Dialog.Root open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <Dialog.Portal>
        <Dialog.Content
          aria-describedby={undefined}
          onOpenAutoFocus={(event) => {
            // Otherwise the close button would light up as the first thing to do.
            event.preventDefault();
            (event.currentTarget as HTMLElement).focus();
          }}
          className="fixed inset-0 z-50 flex animate-in flex-col bg-background text-sm text-foreground outline-none fade-in-0 motion-reduce:animate-none"
        >
          <StageGlow look={look} />

          <header className="relative flex shrink-0 items-center justify-between gap-2 pt-[max(0.75rem,env(safe-area-inset-top))] pr-(--edge-right) pl-(--edge-left)">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <Dialog.Close asChild>
                <Button
                  size="icon-lg"
                  variant="ghost"
                  aria-label={copy.share.close}
                  className="rounded-full"
                >
                  <X />
                </Button>
              </Dialog.Close>
              <div className="min-w-0 max-sm:sr-only">
                <Dialog.Title className="font-medium">{copy.share.title}</Dialog.Title>
                <p className="truncate text-xs text-foreground/80">{subtitle}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setTool('journey')}
              className={cn(
                'flex h-8 min-w-0 cursor-pointer items-center gap-1.5 rounded-full bg-background/60 px-3 text-xs outline-none hover:bg-background/90 focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:h-11',
                !isSafe && 'text-amber-200',
              )}
            >
              <PrivacyIcon aria-hidden className="size-4 shrink-0" />
              <span className="truncate max-[350px]:sr-only">{copy.share.privacy[privacy]}</span>
            </button>
            <div className="flex flex-1 justify-end">
              <ShareMenu
                warning={isSafe ? null : hideHint}
                problem={problem}
                canSavePicture={!isEmpty}
                onSend={canSend ? send : null}
                onDownload={download}
                linkPanel={
                  hidden.lines.length > 0 ? (
                    <LinkPanel
                      shared={shared}
                      hint={
                        view.privatePlaces.length === 0
                          ? copy.share.hide.unknown
                          : copy.share.link.hidden
                      }
                      // The picture can show home when the user chose so, but not next to a link.
                      makePicture={isHiding ? () => makeFile('png') : null}
                    />
                  ) : null
                }
              />
            </div>
          </header>

          <div className="relative flex min-h-0 flex-1 flex-col short:flex-row">
            <div className="relative flex min-h-0 min-w-0 flex-1 items-center justify-center p-4 sm:p-6 short:p-3">
              <CardCanvas
                ref={card}
                drawing={subject}
                isTrip={isTrip}
                options={options}
                texts={texts}
                className="rounded-xl shadow-2xl shadow-black/60"
              />
              {isEmpty && (
                <p
                  role="status"
                  className="panel absolute inset-x-6 top-1/3 mx-auto max-w-xs p-3 text-center"
                >
                  {emptyText}
                </p>
              )}
            </div>

            <Tabs.Root
              value={tool}
              onValueChange={(name) => setTool(name as ToolName)}
              className="relative mx-auto flex w-full max-w-2xl shrink-0 flex-col rounded-t-2xl border-t border-border bg-card/85 pb-[env(safe-area-inset-bottom)] lg:mb-4 lg:rounded-2xl lg:border short:mt-3 short:mr-(--edge-right) short:mb-0 short:w-3/5"
            >
              {outlinesFailed && (
                <p role="alert" className="px-4 pt-3 text-center text-xs text-destructive">
                  {copy.share.outlines.failed}
                </p>
              )}
              {TOOL_NAMES.map((name) => (
                <Tabs.Content
                  key={name}
                  value={name}
                  className="flex min-h-44 animate-in flex-col items-center justify-center-safe gap-3 pointer-coarse:min-h-50 short:min-h-0 short:flex-1 pointer-coarse:gap-2.5 overflow-y-auto rounded-t-2xl px-3 py-3 outline-none duration-200 fade-in-0 slide-in-from-bottom-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset data-[state=inactive]:hidden motion-reduce:animate-none"
                >
                  {trays[name]}
                </Tabs.Content>
              ))}
              <Tabs.List
                aria-label={copy.share.tools}
                className="grid shrink-0 grid-cols-6 border-t border-border px-1 py-1"
              >
                {TOOL_NAMES.map((name) => (
                  <Tabs.Trigger
                    key={name}
                    value={name}
                    className="flex h-13 min-w-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl text-xs text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-[state=active]:bg-white/10 data-[state=active]:font-medium data-[state=active]:text-foreground"
                  >
                    <ToolLabel tool={name} isTrip={isTrip} />
                  </Tabs.Trigger>
                ))}
              </Tabs.List>
            </Tabs.Root>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

import { Download, Share2, X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { copy } from '@/copy';
import { dayToIso, localDay } from '@/domain/time';
import type { DayRange } from '@/domain/types';
import { cn } from '@/lib/utils';
import {
  BACKGROUNDS,
  COLORINGS,
  type Card,
  type CardOptions,
  type CardTexts,
  GRADIENTS,
  GRADIENT_NAMES,
  LINE_COLORS,
  LINE_COLOR_NAMES,
  LINE_WIDTH_NAMES,
  type Look,
  RATIO_NAMES,
  type Ratio,
  STYLE_LOOKS,
  STYLE_NAMES,
  type StyleName,
  TONES,
  TONE_NAMES,
  buildCard,
} from '@/share/card';
import { hidePlaces } from '@/share/hide-places';
import { type Outlines, loadOutlines } from '@/share/outlines';
import { createMeasure, loadCardFont, paintCard } from '@/share/paint';
import { type Figures, computeFigures, findBusiestPlace, selectSubject } from '@/share/route';
import { readShareSalt } from '@/share/salt';
import { readCardFont, toSvg } from '@/share/svg';
import type { TripRange } from '@/view/store';
import type { JourneyItem, JourneyView } from '@/view/types';
import {
  formatClock,
  formatCount,
  formatDate,
  formatDay,
  formatHours,
  formatKm,
  formatRange,
} from './format';
import { RangePicker } from './range-picker';
import { Switch } from './switch';

const FIGURE_NAMES = ['distance', 'time', 'trips', 'places', 'days', 'countries'] as const;
type FigureName = (typeof FIGURE_NAMES)[number];
/** The others are always 1 or 0 for a single trip. */
const TRIP_FIGURES: readonly FigureName[] = ['distance', 'time'];
const MAX_FIGURES = 4;

function describeFigure(name: FigureName, figures: Figures): CardTexts['figures'][number] {
  if (name === 'distance')
    return { value: formatKm(figures.meters), label: copy.share.figure.distance() };
  if (name === 'time')
    return { value: formatHours(figures.milliseconds), label: copy.share.figure.time() };
  return { value: formatCount(figures[name]), label: copy.share.figure[name](figures[name]) };
}

/** Dates, or times when everything is on one day. */
function describeTime(range: DayRange, items: JourneyItem[], isTrip: boolean) {
  const legs = items.filter((item) => item.kind === 'leg');
  const [first, last] = [legs[0], legs[legs.length - 1]];
  const fromDay = isTrip ? localDay(first.start, first.utcOffsetMinutes) : range.fromDay;
  const toDay = isTrip ? localDay(last.end, last.utcOffsetMinutes) : range.toDay;
  const title = formatRange({ fromDay, toDay });
  if (fromDay !== toDay) return { title, start: formatDate(fromDay), end: formatDate(toDay) };
  if (!first) return { title, start: '', end: '' };
  return {
    title,
    start: `${formatDay(first.start, first.utcOffsetMinutes)}, ${formatClock(first.start, first.utcOffsetMinutes)}`,
    end: formatClock(last.end, last.utcOffsetMinutes),
  };
}

function Field({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={title} className="flex flex-col gap-1.5">
      <h3 className="text-xs font-medium text-muted-foreground">{title}</h3>
      {children}
    </div>
  );
}

function Choice({
  isOn,
  className,
  ...props
}: { isOn: boolean } & Omit<React.ComponentProps<typeof Button>, 'variant' | 'size'>) {
  return (
    <Button
      size="sm"
      variant={isOn ? 'default' : 'secondary'}
      aria-pressed={isOn}
      className={cn('min-w-0', className)}
      {...props}
    />
  );
}

function Swatches<Name extends string>({
  names,
  texts,
  current,
  fillOf,
  onChoose,
}: {
  names: readonly Name[];
  texts: Record<Name, string>;
  current: Name;
  fillOf: (name: Name) => string;
  onChoose: (name: Name) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {names.map((name) => (
        <button
          key={name}
          type="button"
          aria-label={texts[name]}
          aria-pressed={name === current}
          onClick={() => onChoose(name)}
          className="size-8 cursor-pointer rounded-full border border-white/25 outline-none focus-visible:ring-3 focus-visible:ring-ring aria-pressed:ring-2 aria-pressed:ring-foreground aria-pressed:ring-offset-2 aria-pressed:ring-offset-popover pointer-coarse:size-11"
          style={{ background: fillOf(name) }}
        />
      ))}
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
  const { background, tone, coloring } = look;
  const [ratio, setRatio] = useState<Ratio>('4:5');
  const [isBusiestOnly, setIsBusiestOnly] = useState(false);
  const [isHiding, setIsHiding] = useState(true);
  const [hasOutlines, setHasOutlines] = useState(false);
  const [outlines, setOutlines] = useState<Outlines | null>(null);
  const [hasWatermark, setHasWatermark] = useState(true);
  const [chosen, setChosen] = useState<FigureName[]>(
    trip ? ['distance', 'time'] : ['distance', 'trips', 'places', 'days'],
  );
  const [problem, setProblem] = useState<string | null>(null);
  const [isFontReady, setIsFontReady] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  /** What the canvas shows now. */
  const card = useRef<Card>(null);
  const [salt] = useState(readShareSalt);

  const busiest = useMemo(() => (trip ? null : findBusiestPlace(view.places)), [view, trip]);
  const around = isBusiestOnly && busiest ? busiest.at : null;
  const whole = useMemo(() => selectSubject(view, { trip, around }), [view, trip, around]);
  const subject = useMemo(
    () => (isHiding ? hidePlaces(whole, view.privatePlaces, salt) : whole),
    [whole, view, isHiding, salt],
  );
  const texts = useMemo((): CardTexts => {
    const figures = computeFigures(view, whole.items);
    return {
      ...describeTime(view.range, whole.items, trip !== null),
      modes: copy.modes,
      figures: FIGURE_NAMES.filter((name) => chosen.includes(name)).map((name) =>
        describeFigure(name, figures),
      ),
    };
  }, [view, whole, trip, chosen]);

  useEffect(() => {
    // Without the font the card still works, with the default one.
    loadCardFont().then(
      () => setIsFontReady(true),
      () => undefined,
    );
  }, []);

  useEffect(() => {
    const context = canvas.current?.getContext('2d');
    if (!context) return;
    const options: CardOptions = {
      ...look,
      style,
      ratio,
      outlines: hasOutlines ? outlines : null,
      watermark: hasWatermark ? copy.appName : null,
    };
    card.current = buildCard(subject, trip !== null, options, texts, createMeasure(context));
    paintCard(context, card.current);
  }, [subject, trip, style, look, ratio, hasOutlines, outlines, hasWatermark, texts, isFontReady]);

  const makeSvg = async () =>
    // Without the font other fonts take its place.
    new Blob([toSvg(card.current!, await readCardFont().catch(() => null))], {
      type: 'image/svg+xml',
    });
  const makePng = () =>
    new Promise<Blob>((resolve, reject) =>
      canvas.current!.toBlob(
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
    setProblem(null);
    setHasOutlines(isOn);
    if (!isOn || outlines) return;
    loadOutlines().then(
      (loaded) => setOutlines(() => loaded),
      () => {
        setHasOutlines(false);
        setProblem(copy.share.outlines.failed);
      },
    );
  };
  const toggleFigure = (name: FigureName) =>
    setChosen(chosen.includes(name) ? chosen.filter((each) => each !== name) : [...chosen, name]);

  const isEmpty = subject.lines.length === 0;
  const emptyText = whole.lines.length > 0 ? copy.share.allHidden : copy.share.empty;
  const subtitle = trip ? copy.share.trip(texts.title) : copy.share.range(texts.title);
  const hideHint = !isHiding
    ? copy.share.exposed
    : view.privatePlaces.length === 0
      ? copy.share.hide.unknown
      : copy.share.hide.hint;

  return (
    <Dialog.Root open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-0 z-50 flex flex-col bg-popover text-sm text-popover-foreground outline-none lg:inset-auto lg:top-1/2 lg:left-1/2 lg:h-[min(46rem,calc(100dvh-3rem))] lg:w-[min(62rem,calc(100vw-3rem))] lg:-translate-1/2 lg:rounded-xl lg:ring-1 lg:ring-foreground/10"
        >
          <div className="flex shrink-0 items-center gap-2 border-b border-border px-4 py-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
            <div className="min-w-0 flex-1">
              <Dialog.Title className="font-medium">{copy.share.title}</Dialog.Title>
              <p className="truncate text-xs text-muted-foreground">{subtitle}</p>
            </div>
            <Dialog.Close asChild>
              <Button size="icon-sm" variant="ghost" aria-label={copy.share.close}>
                <X />
              </Button>
            </Dialog.Close>
          </div>

          <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
            <div className="relative flex h-[40dvh] shrink-0 items-center justify-center bg-background p-4 lg:h-auto lg:min-w-0 lg:flex-1 lg:shrink lg:p-6">
              <canvas
                ref={canvas}
                role="img"
                aria-label={copy.share.preview}
                className={cn(
                  'max-h-full max-w-full rounded-md ring-1 ring-foreground/10',
                  background === 'transparent' &&
                    (tone === 'paper' ? 'checkers-light' : 'checkers'),
                )}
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

            <div className="flex min-h-0 flex-1 flex-col lg:w-80 lg:flex-none lg:border-l lg:border-border">
              <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto overscroll-contain p-4 [scrollbar-color:var(--input)_transparent] [scrollbar-width:thin]">
                <Field title={copy.share.style}>
                  <div className="grid grid-cols-2 gap-1.5">
                    {STYLE_NAMES.map((name) => (
                      <Choice key={name} isOn={name === style} onClick={() => chooseStyle(name)}>
                        {copy.share.styles[name]}
                      </Choice>
                    ))}
                  </div>
                </Field>
                {!trip && (
                  <Field title={copy.range.label}>
                    <div className="flex rounded-lg border border-border">
                      <RangePicker range={view.range} extent={extent} />
                    </div>
                  </Field>
                )}
                {busiest && (
                  <Field title={copy.share.area}>
                    <div className="grid grid-cols-2 gap-1.5">
                      <Choice isOn={!isBusiestOnly} onClick={() => setIsBusiestOnly(false)}>
                        {copy.share.areas.all}
                      </Choice>
                      <Choice isOn={isBusiestOnly} onClick={() => setIsBusiestOnly(true)}>
                        <span className="truncate">
                          {copy.share.areas.busiest(busiest.nearestCity)}
                        </span>
                      </Choice>
                    </div>
                    {isBusiestOnly && (
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        {copy.share.areaHint}
                      </p>
                    )}
                  </Field>
                )}
                <div className="-mx-2">
                  <Switch
                    text={{ name: copy.share.hide.name, hint: hideHint }}
                    isOn={isHiding}
                    onChange={setIsHiding}
                  />
                </div>
                <Field title={copy.share.ratio}>
                  <div className="grid grid-cols-4 gap-1.5">
                    {RATIO_NAMES.map((name) => (
                      <Choice key={name} isOn={name === ratio} onClick={() => setRatio(name)}>
                        {name}
                      </Choice>
                    ))}
                  </div>
                </Field>
                <Field title={copy.share.coloring}>
                  <div className="grid grid-cols-2 gap-1.5">
                    {COLORINGS.map((name) => (
                      <Choice
                        key={name}
                        isOn={name === coloring}
                        onClick={() => change({ coloring: name })}
                      >
                        {copy.share.colorings[name]}
                      </Choice>
                    ))}
                  </div>
                  {coloring === 'single' && (
                    <Swatches
                      names={LINE_COLOR_NAMES}
                      texts={copy.share.lineColors}
                      current={look.lineColor}
                      fillOf={(name) => LINE_COLORS[name] ?? TONES[tone].ink}
                      onChoose={(lineColor) => change({ lineColor })}
                    />
                  )}
                  {coloring === 'gradient' && (
                    <Swatches
                      names={GRADIENT_NAMES}
                      texts={copy.share.gradients}
                      current={look.gradient}
                      fillOf={(name) => `linear-gradient(45deg, ${GRADIENTS[name].join(', ')})`}
                      onChoose={(gradient) => change({ gradient })}
                    />
                  )}
                </Field>
                <Field title={copy.share.lineWidth}>
                  <div className="grid grid-cols-3 gap-1.5">
                    {LINE_WIDTH_NAMES.map((name) => (
                      <Choice
                        key={name}
                        isOn={name === look.lineWidth}
                        onClick={() => change({ lineWidth: name })}
                      >
                        {copy.share.lineWidths[name]}
                      </Choice>
                    ))}
                  </div>
                </Field>
                <div className="-mx-2">
                  <Switch
                    text={copy.share.glow}
                    isOn={look.hasGlow}
                    onChange={(hasGlow) => change({ hasGlow })}
                  />
                  <Switch
                    text={{
                      name: copy.share.stops.name,
                      hint: trip ? copy.share.stops.trip : copy.share.stops.hint,
                    }}
                    isOn={look.hasStops}
                    onChange={(hasStops) => change({ hasStops })}
                  />
                  <Switch text={copy.share.outlines} isOn={hasOutlines} onChange={toggleOutlines} />
                </div>
                <Field title={copy.share.background}>
                  <div className="grid grid-cols-3 gap-1.5">
                    {BACKGROUNDS.map((name) => (
                      <Choice
                        key={name}
                        isOn={name === background}
                        onClick={() => change({ background: name })}
                      >
                        {copy.share.backgrounds[name]}
                      </Choice>
                    ))}
                  </div>
                </Field>
                <Field title={background === 'transparent' ? copy.share.textTone : copy.share.tone}>
                  <Swatches
                    names={TONE_NAMES}
                    texts={copy.share.tones}
                    current={tone}
                    fillOf={(name) =>
                      background === 'transparent'
                        ? TONES[name].ink
                        : `linear-gradient(135deg, ${TONES[name].ground}, ${TONES[name].end})`
                    }
                    onChoose={(tone) => change({ tone })}
                  />
                </Field>
                <Field title={copy.share.figures}>
                  <div className="flex flex-wrap gap-1.5">
                    {(trip ? TRIP_FIGURES : FIGURE_NAMES).map((name) => {
                      const isOn = chosen.includes(name);
                      return (
                        <Choice
                          key={name}
                          isOn={isOn}
                          disabled={!isOn && chosen.length >= MAX_FIGURES}
                          onClick={() => toggleFigure(name)}
                        >
                          {copy.share.figure[name](2)}
                        </Choice>
                      );
                    })}
                  </div>
                </Field>
                <div className="-mx-2">
                  <Switch
                    text={copy.share.watermark}
                    isOn={hasWatermark}
                    onChange={setHasWatermark}
                  />
                </div>
              </div>

              <div className="flex shrink-0 flex-col gap-2 border-t border-border p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
                {problem && (
                  <p role="alert" className="text-xs text-destructive">
                    {problem}
                  </p>
                )}
                <div className="flex gap-2">
                  {canSend && (
                    <Button className="flex-1" disabled={isEmpty} onClick={send}>
                      <Share2 />
                      {copy.share.send}
                    </Button>
                  )}
                  {(['png', 'svg'] as const).map((format) => (
                    <Button
                      key={format}
                      className={cn(!canSend && 'flex-1')}
                      variant={canSend || format === 'svg' ? 'secondary' : 'default'}
                      aria-label={copy.share.download[format]}
                      disabled={isEmpty}
                      onClick={() => download(format)}
                    >
                      <Download />
                      {format.toUpperCase()}
                    </Button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

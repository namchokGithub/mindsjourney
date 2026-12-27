import { Dialog } from 'radix-ui';
import {
  type CSSProperties,
  type KeyboardEvent,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { Button } from '@/components/ui/button';
import { copy } from '@/copy';
import { useCameraStore } from '@/globe/camera-store';
import { cn } from '@/lib/utils';
import { usePlaybackStore } from '@/playback/store';
import { Mascot } from './mascot';
import { TOUR_STEPS, type TourStep, endTour, nextTourStep, useTourStore } from './tour-store';

type Box = { left: number; top: number; right: number; bottom: number };

const LIGHT_PADDING = 6;
const CARD_WIDTH = 352;
const CARD_GAP = 12;
const WINDOW_GAP = 12;

const boxesOf = (selector: string): Box[] =>
  [...document.querySelectorAll(selector)]
    .map((element) => element.getBoundingClientRect())
    // The tools exist twice, and one of the two is hidden.
    .filter(({ width }) => width > 0)
    .map(({ left, top, right, bottom }) => ({ left, top, right, bottom }));

/** The bar at the top stays clear of the notch, so its sides are the limits for the card too. */
const headerBox = (): Box =>
  boxesOf('header')[0] ?? {
    left: WINDOW_GAP,
    top: WINDOW_GAP,
    right: innerWidth - WINDOW_GAP,
    bottom: WINDOW_GAP,
  };

/** What the panels leave free. */
function globeBox(): Box {
  const { covered } = useCameraStore.getState();
  return {
    left: LIGHT_PADDING,
    top: headerBox().bottom + WINDOW_GAP,
    right: innerWidth - covered.right - LIGHT_PADDING,
    bottom: innerHeight - covered.bottom - 2 * WINDOW_GAP,
  };
}

/** One box around everything that the step is about. */
function lightOf(step: TourStep): Box {
  if (step === 'globe') return globeBox();
  const boxes = boxesOf(`[data-tour="${step}"]`);
  if (boxes.length === 0) {
    const [x, y] = [innerWidth / 2, innerHeight / 2];
    return { left: x, top: y, right: x, bottom: y };
  }
  return {
    left: Math.min(...boxes.map(({ left }) => left)) - LIGHT_PADDING,
    top: Math.min(...boxes.map(({ top }) => top)) - LIGHT_PADDING,
    right: Math.max(...boxes.map(({ right }) => right)) + LIGHT_PADDING,
    bottom: Math.max(...boxes.map(({ bottom }) => bottom)) + LIGHT_PADDING,
  };
}

type Layout = { light: Box; header: Box; open: Box[]; width: number; height: number };

const measure = (step: TourStep): Layout => ({
  light: lightOf(step),
  header: headerBox(),
  open: step === 'play' ? boxesOf('[data-tour-open]') : [],
  width: innerWidth,
  height: innerHeight,
});

/** The controls move when the window turns or a panel changes, so this looks in every frame. */
function useLayout(step: TourStep): Layout | null {
  const [layout, setLayout] = useState<Layout | null>(null);
  useLayoutEffect(() => {
    let last = '';
    let frame = 0;
    const update = () => {
      const next = measure(step);
      const text = JSON.stringify(next);
      if (text !== last) setLayout(next);
      last = text;
      frame = requestAnimationFrame(update);
    };
    update();
    return () => cancelAnimationFrame(frame);
  }, [step]);
  return layout;
}

/** The whole window without the controls that the user may try. */
function closedArea({ open, width, height }: Layout): string {
  const holes = open.map(
    ({ left, top, right, bottom }) => `M${left} ${top}H${right}V${bottom}H${left}Z`,
  );
  return `path(evenodd, "M0 0H${width}V${height}H0Z${holes.join('')}")`;
}

/** Next to the light, on the side with more space. The globe is so large that the card is on it. */
function cardStyle(step: TourStep, { light, header, height }: Layout): CSSProperties {
  const cardWidth = Math.min(CARD_WIDTH, header.right - header.left);
  const isInside = step === 'globe';
  const isBelow = !isInside && light.top + light.bottom < height;
  const edge = isInside ? light.bottom - CARD_GAP : light.top - CARD_GAP;
  const wanted = isInside ? light.left + LIGHT_PADDING : (light.left + light.right - cardWidth) / 2;
  const top = isBelow ? light.bottom + CARD_GAP : edge;
  return {
    width: cardWidth,
    left: Math.max(header.left, Math.min(header.right - cardWidth, wanted)),
    top,
    translate: isBelow ? '0 0' : '0 -100%',
    maxHeight: (isBelow ? height - top : top) - WINDOW_GAP,
  };
}

/** Everything behind the card is dark, so Tab stays on the buttons of the card. */
function keepFocus(event: KeyboardEvent<HTMLElement>) {
  if (event.key !== 'Tab') return;
  const buttons = [...event.currentTarget.querySelectorAll('button')];
  const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
  const step = event.shiftKey ? -1 : 1;
  buttons[(index + step + buttons.length) % buttons.length].focus();
  event.preventDefault();
}

function TourCard({ index }: { index: number }) {
  const step = TOUR_STEPS[index];
  const layout = useLayout(step);
  const next = useRef<HTMLButtonElement>(null);
  const isLast = index === TOUR_STEPS.length - 1;
  const { title, body } = copy.tour.steps[step];

  // The first step ends when the user does what it says.
  useEffect(() => {
    if (step !== 'play') return;
    return usePlaybackStore.subscribe((now, before) => {
      if (now.status === 'playing' && before.status !== 'playing') nextTourStep();
    });
  }, [step]);

  // After the first step the focus may still be on the play button.
  const isPlaced = layout !== null;
  useEffect(() => {
    if (isPlaced) next.current?.focus({ preventScroll: true });
  }, [index, isPlaced]);

  if (!layout) return null;
  const { light } = layout;
  return (
    <Dialog.Root open modal={false} onOpenChange={(isOpen) => !isOpen && endTour()}>
      <Dialog.Portal>
        <div
          aria-hidden
          className="fixed inset-0 z-50"
          style={{ clipPath: closedArea(layout) }}
          // Keeps the focus on the card.
          onPointerDown={(event) => event.preventDefault()}
          onMouseDown={(event) => event.preventDefault()}
        />
        <div
          aria-hidden
          className="pointer-events-none fixed z-50 animate-in rounded-xl shadow-[0_0_0_200vmax_rgb(2_4_10/0.72)] ring-2 ring-primary/70 transition-[left,top,width,height] duration-300 fade-in-0 motion-reduce:animate-none motion-reduce:transition-none"
          style={{
            left: light.left,
            top: light.top,
            width: light.right - light.left,
            height: light.bottom - light.top,
          }}
        />
        <Dialog.Content
          data-tour-card
          onInteractOutside={(event) => event.preventDefault()}
          onKeyDown={keepFocus}
          className="fixed z-50 flex animate-in gap-3 overflow-y-auto rounded-xl bg-popover p-4 text-sm text-popover-foreground ring-1 ring-foreground/10 transition-[left,top,translate] duration-300 outline-none fade-in-0 motion-reduce:animate-none motion-reduce:transition-none short:p-3"
          style={cardStyle(step, layout)}
        >
          <Mascot className="-mt-1 -ml-1 size-14" />
          <div className="min-w-0 flex-1">
            <div aria-live="polite">
              <Dialog.Title className="text-base font-semibold">{title}</Dialog.Title>
              <Dialog.Description className="mt-1 text-muted-foreground">{body}</Dialog.Description>
            </div>
            <div className="mt-4 flex items-center gap-2 short:mt-2">
              <span className="flex flex-1 gap-1.5">
                <span className="sr-only">{copy.tour.position(index + 1, TOUR_STEPS.length)}</span>
                {TOUR_STEPS.map((name, dot) => (
                  <span
                    key={name}
                    aria-hidden
                    className={cn(
                      'size-1.5 rounded-full',
                      dot === index ? 'bg-primary' : 'bg-foreground/25',
                    )}
                  />
                ))}
              </span>
              {!isLast && (
                <Button size="sm" variant="ghost" onClick={endTour}>
                  {copy.tour.skip}
                </Button>
              )}
              <Button ref={next} size="sm" onClick={nextTourStep}>
                {isLast ? copy.tour.done : copy.tour.next}
              </Button>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Shows the main controls one after another, like the first minutes of a game. */
export function Tour() {
  const step = useTourStore((state) => state.step);
  return step === null ? null : <TourCard index={step} />;
}

import { X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import {
  type KeyboardEvent,
  type PointerEvent,
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Button } from '@/components/ui/button';
import { copy } from '@/copy';
import { DAY_MS, addMonths, firstOfMonth, weekdayOf, weeksBetween } from '@/domain/time';
import type { DayRange } from '@/domain/types';
import { DAY_COLORS } from '@/globe/palette';
import { cn } from '@/lib/utils';
import {
  DAY_METRICS,
  type DayMetric,
  type JourneyDay,
  findLimits,
  levelOf,
  summarizeDays,
} from '@/statistics/journey-days';
import { requestDays, setRange, useViewStore } from '@/view/store';
import {
  formatKm,
  formatLongDate,
  formatMonth,
  formatRange,
  formatShortDate,
  formatShortMonth,
  formatWeekday,
} from './format';
import { Picker, SEGMENT, SEGMENTS } from './picker';

/** A year that starts on a Sunday and has 366 days touches 54 weeks. */
const MAX_WEEKS = 54;
const DAYS_PER_WEEK = 7;
/** Any Monday. */
const A_MONDAY = 4;
const NO_DATA = 'border border-dashed border-foreground/15';
const LABEL =
  'cursor-pointer rounded-sm text-left outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40';

type DayMap = ReadonlyMap<number, JourneyDay>;

const yearOf = (day: number) => new Date(day * DAY_MS).getUTCFullYear();
const firstOfYear = (year: number) => Date.UTC(year, 0) / DAY_MS;

function describeDay(day: JourneyDay | undefined): string {
  if (!day) return copy.calendar.noData;
  return [
    day.meters > 0 ? formatKm(day.meters) : copy.calendar.none.meters,
    day.places > 0 && copy.calendar.places(day.places),
    day.newPlaces > 0 && copy.calendar.newPlaces(day.newPlaces),
    !day.hasStart && copy.calendar.longVisit,
  ]
    .filter(Boolean)
    .join(' · ');
}

const rangeOf = (a: number, b: number): DayRange => ({
  fromDay: Math.min(a, b),
  toDay: Math.max(a, b),
});

function daysIn(days: DayMap, { fromDay, toDay }: DayRange): JourneyDay[] {
  const found: JourneyDay[] = [];
  for (let day = fromDay; day <= toDay; day++) {
    const data = days.get(day);
    if (data) found.push(data);
  }
  return found;
}

function YearSummary({
  days,
  onChoose,
}: {
  days: JourneyDay[];
  onChoose: (range: DayRange) => void;
}) {
  const { meters, travelDays, longestRun, farthest } = summarizeDays(days);
  if (!longestRun || !farthest) return null;
  const runDays = longestRun.toDay - longestRun.fromDay + 1;
  const button = cn(LABEL, 'underline decoration-foreground/25 underline-offset-3');
  return (
    <p className="flex flex-wrap gap-x-3 px-1 text-xs text-muted-foreground tabular-nums pointer-coarse:[&>*]:flex pointer-coarse:[&>*]:min-h-11 pointer-coarse:[&>*]:items-center">
      <span>{formatKm(meters)}</span>
      <span>{copy.calendar.travelDays(travelDays)}</span>
      {runDays > 1 && (
        <button type="button" className={button} onClick={() => onChoose(longestRun)}>
          {copy.calendar.longestRun(runDays)}
        </button>
      )}
      <button
        type="button"
        className={button}
        onClick={() => onChoose({ fromDay: farthest.day, toDay: farthest.day })}
      >
        {copy.calendar.farthest(formatKm(farthest.meters), formatShortDate(farthest.day))}
      </button>
    </p>
  );
}

/** Weeks go to the right in a wide window, and down in a narrow one. The first week is 0. */
const placeAt = (week: number, weekday: number, isWide: boolean) =>
  isWide
    ? { gridColumn: week + 2, gridRow: weekday + 2 }
    : { gridColumn: weekday + 2, gridRow: week + 1 };

/** There can be thousands of days, so a year draws again only when something in it changes. */
const Year = memo(function Year({
  year,
  extent,
  days,
  metric,
  limits,
  isWide,
  current,
  chosenFrom,
  chosenTo,
  onChoose,
}: {
  year: number;
  extent: DayRange;
  days: DayMap;
  metric: DayMetric;
  limits: number[];
  isWide: boolean;
  /** The day that Tab reaches, when it is in this year. */
  current: number | null;
  /** The part of the chosen days in this year. Numbers, because a new object would draw it again. */
  chosenFrom: number | null;
  chosenTo: number | null;
  onChoose: (range: DayRange) => void;
}) {
  const first = firstOfYear(year);
  const weeks = weeksBetween(first, firstOfYear(year + 1));
  const hasStart = (fromDay: number, next: number) => {
    for (let day = fromDay; day < next; day++) if (days.get(day)?.hasStart) return true;
    return false;
  };
  // A wide window shows all months, so that the years line up. A narrow one has no space to waste.
  const isShown = (day: number) => day >= extent.fromDay && day <= extent.toDay;
  const start = isWide ? first : Math.max(first, extent.fromDay);
  const weekOf = (day: number) => Math.floor((day - start + weekdayOf(start)) / DAYS_PER_WEEK);
  return (
    <section
      aria-label={String(year)}
      className={cn(
        'shrink-0 [content-visibility:auto]',
        isWide
          ? '[contain-intrinsic-size:auto_11rem]'
          : '[contain-intrinsic-size:auto_96rem] pointer-coarse:[contain-intrinsic-size:auto_153rem]',
      )}
    >
      <div className="mb-1 flex flex-wrap items-baseline gap-x-3">
        <h3 className="text-base font-semibold tabular-nums">
          <button
            type="button"
            aria-label={copy.calendar.showYear(String(year))}
            disabled={!hasStart(first, firstOfYear(year + 1))}
            onClick={() => onChoose({ fromDay: first, toDay: firstOfYear(year + 1) - 1 })}
            className={cn(LABEL, 'px-1 hover:underline pointer-coarse:min-h-11')}
          >
            {year}
          </button>
        </h3>
        <YearSummary
          days={daysIn(days, { fromDay: first, toDay: firstOfYear(year + 1) - 1 })}
          onChoose={onChoose}
        />
      </div>
      <div
        className="grid gap-[3px] p-1"
        style={{
          gridTemplateColumns: isWide
            ? `2rem repeat(${MAX_WEEKS}, minmax(0, 1fr))`
            : `2.25rem repeat(${DAYS_PER_WEEK}, minmax(0, 1fr))`,
        }}
      >
        {isWide &&
          [0, 2, 4].map((weekday) => (
            <span
              key={weekday}
              aria-hidden
              style={placeAt(-1, weekday, true)}
              className="self-center text-xs leading-none text-muted-foreground"
            >
              {formatWeekday(A_MONDAY + weekday)}
            </span>
          ))}
        {Array.from({ length: 12 }, (_, i) => addMonths(first, i)).map((month) => {
          const next = addMonths(month, 1);
          if (!isWide && (next <= extent.fromDay || month > extent.toDay)) return null;
          // The first week that is mostly in the month.
          const week = weekOf(Math.max(month + 6, start));
          return (
            <button
              key={month}
              type="button"
              aria-label={copy.calendar.showMonth(formatMonth(month))}
              disabled={!hasStart(month, next)}
              onClick={() => onChoose({ fromDay: month, toDay: next - 1 })}
              style={
                isWide
                  ? { gridRow: 1, gridColumn: `${week + 2} / span 4` }
                  : { gridColumn: 1, gridRow: `${week + 1} / span 2` }
              }
              className={cn(
                LABEL,
                'text-xs text-muted-foreground',
                !isWide &&
                  'self-start py-1.5 pointer-coarse:-ml-2 pointer-coarse:min-h-11 pointer-coarse:pl-2',
              )}
            >
              {formatShortMonth(month)}
            </button>
          );
        })}
        {weeks.map((week) =>
          week.map((day, weekday) => {
            if (day === null || !isShown(day)) return null;
            const data = days.get(day);
            return (
              <button
                key={day}
                type="button"
                data-day={day}
                data-chosen={
                  (chosenFrom !== null &&
                    chosenTo !== null &&
                    day >= chosenFrom &&
                    day <= chosenTo) ||
                  undefined
                }
                tabIndex={day === current ? 0 : -1}
                aria-disabled={!data?.hasStart}
                aria-label={`${formatLongDate(day)}: ${describeDay(data)}`}
                style={{
                  ...placeAt(weekOf(day), weekday, isWide),
                  backgroundColor: data && DAY_COLORS[levelOf(data[metric], limits)],
                }}
                className={cn(
                  'cursor-pointer outline-none hover:ring-2 hover:ring-foreground/70 focus-visible:ring-2 focus-visible:ring-ring aria-disabled:cursor-default in-[[data-choosing]]:not-data-chosen:opacity-30',
                  isWide ? 'aspect-square rounded-[3px]' : 'h-7 rounded-[4px] pointer-coarse:h-11',
                  !data && NO_DATA,
                  day === current && 'ring-2 ring-foreground',
                )}
              />
            );
          }),
        )}
      </div>
    </section>
  );
});

/** The part of the chosen days that is in the year. */
function clip(chosen: DayRange | null, year: number) {
  const [first, last] = [firstOfYear(year), firstOfYear(year + 1) - 1];
  if (!chosen || chosen.toDay < first || chosen.fromDay > last)
    return { chosenFrom: null, chosenTo: null };
  return { chosenFrom: Math.max(first, chosen.fromDay), chosenTo: Math.min(last, chosen.toDay) };
}

function Legend({ metric }: { metric: DayMetric }) {
  const box = 'size-3 shrink-0 rounded-[3px]';
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
      <span className="flex items-center gap-1.5">
        <span aria-hidden className={cn(box, NO_DATA)} />
        {copy.calendar.noData}
      </span>
      <span className="flex items-center gap-1.5">
        <span aria-hidden className={box} style={{ backgroundColor: DAY_COLORS[0] }} />
        {copy.calendar.none[metric]}
      </span>
      <span className="flex items-center gap-1.5">
        {copy.calendar.less}
        <span aria-hidden className="flex gap-[3px]">
          {DAY_COLORS.slice(1).map((color) => (
            <span key={color} className={box} style={{ backgroundColor: color }} />
          ))}
        </span>
        {copy.calendar.more}
      </span>
    </div>
  );
}

/** How far a key moves the focus. The arrows follow the direction of the weeks on the screen. */
function dayAfterKey(key: string, day: number, isWide: boolean): number | null {
  const [across, down] = isWide ? [DAYS_PER_WEEK, 1] : [1, DAYS_PER_WEEK];
  switch (key) {
    case 'ArrowLeft':
      return day - across;
    case 'ArrowRight':
      return day + across;
    case 'ArrowUp':
      return day - down;
    case 'ArrowDown':
      return day + down;
    case 'PageUp':
      return addMonths(day, -1);
    case 'PageDown':
      return addMonths(day, 1);
    case 'Home':
      return firstOfMonth(day);
    case 'End':
      return addMonths(firstOfMonth(day), 1) - 1;
    default:
      return null;
  }
}

const dayOf = (target: EventTarget) => {
  const cell = target instanceof Element ? target.closest<HTMLElement>('[data-day]') : null;
  return cell ? Number(cell.dataset.day) : null;
};

/** Every day of the whole timeline. A day, a month, or a year becomes the date range of the globe. */
export default function JourneyCalendar({
  range,
  extent,
  isWide,
  onClose,
}: {
  range: DayRange;
  extent: DayRange;
  isWide: boolean;
  onClose: () => void;
}) {
  const days = useViewStore((state) => state.days);
  const [metric, setMetric] = useState<DayMetric>('meters');
  const [current, setCurrent] = useState(range.toDay);
  /** The day under the mouse. */
  const [pointed, setPointed] = useState<number | null>(null);
  const content = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const isTouch = useRef(false);
  /** Where a choice of several days started. It ends at the current day. */
  const [anchor, setAnchor] = useState<number | null>(null);
  const drag = useRef<AbortController | null>(null);
  useEffect(() => () => drag.current?.abort(), []);
  useEffect(() => {
    if (!days) requestDays();
  }, [days]);

  const byDay = useMemo(() => new Map(days?.map((day) => [day.day, day])), [days]);
  const limits = useMemo(() => findLimits(days ?? [], metric), [days, metric]);
  const lastYear = yearOf(extent.toDay);
  const years = Array.from(
    { length: lastYear - yearOf(extent.fromDay) + 1 },
    (_, i) => lastYear - i,
  );
  const cellOf = (day: number) =>
    scroller.current?.querySelector<HTMLElement>(`[data-day="${day}"]`);
  const hasDays = days !== null;
  const [opened] = useState(range.toDay);
  useEffect(() => {
    if (hasDays)
      scroller.current
        ?.querySelector(`[data-day="${opened}"]`)
        ?.scrollIntoView({ block: 'center' });
  }, [hasDays, opened, isWide]);

  const choose = useCallback(
    ({ fromDay, toDay }: DayRange) => {
      setRange({
        fromDay: Math.max(extent.fromDay, fromDay),
        toDay: Math.min(extent.toDay, toDay),
      });
      onClose();
    },
    [extent, onClose],
  );
  /** A range without any visit or trip would leave the globe empty. */
  const canOpen = (range: DayRange) => daysIn(byDay, range).some(({ hasStart }) => hasStart);
  const open = (range: DayRange) => {
    if (canOpen(range)) choose(range);
  };

  /** Follows the mouse until the button goes up, also outside the calendar. */
  const startDrag = (event: PointerEvent, day: number) => {
    const from = event.shiftKey ? (anchor ?? current) : day;
    let to = day;
    setAnchor(from === to ? null : from);
    setCurrent(to);
    drag.current?.abort();
    const controller = new AbortController();
    drag.current = controller;
    const { signal } = controller;
    window.addEventListener(
      'pointerover',
      ({ target }) => {
        const over = target && dayOf(target);
        if (over === null || over === to) return;
        to = over;
        setAnchor(from);
        setCurrent(to);
      },
      { signal },
    );
    window.addEventListener(
      'pointerup',
      () => {
        controller.abort();
        // The click that follows opens a single day.
        if (from === to) setAnchor(null);
        else open(rangeOf(from, to));
      },
      { signal },
    );
    window.addEventListener('pointercancel', () => controller.abort(), { signal });
  };
  const handleKeyDown = (event: KeyboardEvent) => {
    isTouch.current = false;
    const day = dayOf(event.target);
    const next = day === null ? null : dayAfterKey(event.key, day, isWide);
    if (next === null) return;
    event.preventDefault();
    if (!event.shiftKey) setAnchor(null);
    else if (anchor === null) setAnchor(day);
    cellOf(Math.min(extent.toDay, Math.max(extent.fromDay, next)))?.focus();
  };

  const chosen = anchor === null ? null : rangeOf(anchor, current);
  const chosenDays = chosen && chosen.toDay - chosen.fromDay + 1;
  const shown = pointed ?? current;
  const shownDay = byDay.get(shown);
  const describeChosen = (range: DayRange) => {
    const { meters, travelDays } = summarizeDays(daysIn(byDay, range));
    return `${formatKm(meters)} · ${copy.calendar.travelDays(travelDays)}`;
  };
  return (
    <Dialog.Root open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 animate-in bg-black/50 fade-in-0 motion-reduce:animate-none" />
        <Dialog.Content
          ref={content}
          aria-describedby={undefined}
          onEscapeKeyDown={(event) => {
            if (anchor === null) return;
            // The first Escape only takes back the choice.
            event.preventDefault();
            drag.current?.abort();
            setAnchor(null);
          }}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            content.current?.focus();
          }}
          className={cn(
            'panel fixed inset-x-0 bottom-0 z-50 flex h-[88dvh] animate-in flex-col gap-3 rounded-b-none bg-card pt-3 pr-[env(safe-area-inset-right)] pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[env(safe-area-inset-left)] text-sm outline-none slide-in-from-bottom-8 fade-in-0 motion-reduce:animate-none lg:inset-x-8 lg:top-1/2 lg:bottom-auto lg:mx-auto lg:h-auto lg:max-h-[84dvh] lg:-translate-y-1/2 lg:rounded-xl lg:pb-4 short:h-dvh',
            isWide ? 'lg:max-w-5xl' : 'lg:max-w-2xl',
          )}
        >
          <div className="flex flex-wrap items-center gap-3 px-4">
            <Dialog.Title className="flex-1 text-base font-semibold">
              {copy.calendar.title}
            </Dialog.Title>
            <MetricPicker current={metric} onChoose={setMetric} />
            <Dialog.Close asChild>
              <Button size="icon-sm" variant="ghost" aria-label={copy.calendar.close}>
                <X />
              </Button>
            </Dialog.Close>
          </div>
          <div className="px-4">
            <Legend metric={metric} />
          </div>
          {!isWide && (
            <div
              aria-hidden
              className="grid gap-[3px] border-b border-border px-5 pb-1 text-center text-xs text-muted-foreground"
              style={{ gridTemplateColumns: '2.25rem repeat(7, minmax(0, 1fr))' }}
            >
              <span />
              {Array.from({ length: DAYS_PER_WEEK }, (_, i) => (
                <span key={i}>{formatWeekday(A_MONDAY + i)}</span>
              ))}
            </div>
          )}
          {/* The days inside are buttons. These handlers save thousands of functions. */}
          <div
            ref={scroller}
            onKeyDown={handleKeyDown}
            data-choosing={chosen ? '' : undefined}
            onPointerDown={(event) => {
              isTouch.current = event.pointerType !== 'mouse';
              const day = dayOf(event.target);
              if (day !== null && !isTouch.current && event.button === 0) startDrag(event, day);
            }}
            onPointerOver={(event) =>
              event.pointerType === 'mouse' && setPointed(dayOf(event.target))
            }
            onPointerLeave={() => setPointed(null)}
            onFocus={(event) => setCurrent(dayOf(event.target) ?? current)}
            onClick={(event) => {
              const day = dayOf(event.target);
              if (day === null) return;
              setCurrent(day);
              // A finger cannot point at a day first, so a tap only shows what is in it.
              if (!isTouch.current) open(rangeOf(anchor ?? day, day));
            }}
            className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-4 select-none [scrollbar-color:var(--input)_transparent] [scrollbar-width:thin]"
          >
            {days ? (
              years.map((year) => (
                <Year
                  key={year}
                  year={year}
                  extent={extent}
                  days={byDay}
                  metric={metric}
                  limits={limits}
                  isWide={isWide}
                  current={yearOf(current) === year ? current : null}
                  {...clip(chosen, year)}
                  onChoose={choose}
                />
              ))
            ) : (
              <p role="status" className="py-10 text-center text-muted-foreground">
                {copy.loading}
              </p>
            )}
          </div>
          <div className="flex min-h-14 items-center gap-3 border-t border-border px-4 pt-3">
            {days && (
              <>
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 font-medium">
                    {chosen ? formatRange(chosen) : formatLongDate(shown)}
                  </p>
                  <p className="line-clamp-2 text-xs text-muted-foreground">
                    {chosen
                      ? chosenDays === 1
                        ? copy.calendar.addDaysHint
                        : describeChosen(chosen)
                      : [describeDay(shownDay), shownDay?.cities.join(', ')]
                          .filter(Boolean)
                          .join(' · ')}
                  </p>
                </div>
                {/* A finger that moves scrolls, so it chooses the first and the last day. */}
                {chosen ? (
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={copy.calendar.clearDays}
                    onClick={() => setAnchor(null)}
                  >
                    <X />
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setAnchor(current)}
                    className="hidden pointer-coarse:inline-flex"
                  >
                    {copy.calendar.addDays}
                  </Button>
                )}
                <Button
                  size="sm"
                  disabled={!canOpen(chosen ?? rangeOf(shown, shown))}
                  onClick={() => open(chosen ?? rangeOf(shown, shown))}
                >
                  {chosenDays && chosenDays > 1
                    ? copy.calendar.showDays(chosenDays)
                    : copy.calendar.showDay}
                </Button>
              </>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function MetricPicker({
  current,
  onChoose,
}: {
  current: DayMetric;
  onChoose: (metric: DayMetric) => void;
}) {
  return (
    <Picker
      title={copy.calendar.metric}
      names={DAY_METRICS}
      current={current}
      onChoose={onChoose}
      className={cn(SEGMENTS, 'grid-cols-3 max-sm:order-last max-sm:w-full')}
      itemClassName={cn(SEGMENT, 'min-h-8 px-3 pointer-coarse:min-h-11')}
    >
      {(name) => copy.calendar.metrics[name]}
    </Picker>
  );
}

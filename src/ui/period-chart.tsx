import { ChevronRight } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { copy } from '@/copy';
import { localDay } from '@/domain/time';
import { cn } from '@/lib/utils';
import { usePlaybackStore } from '@/playback/store';
import { itemAt } from '@/timeline/build-schedule';
import { type Period, type PeriodLevel, buildPeriods, levelFor, totalDays } from '@/view/periods';
import type { JourneyView } from '@/view/types';
import { formatKm, formatPeriod, formatRange, formatTick } from './format';
import { seekTo } from './seek';

const FINER: Record<PeriodLevel, PeriodLevel> = { year: 'month', month: 'day', day: 'day' };
/** A day with data but without a trip still needs something to see. */
const MIN_BAR_PERCENT = 6;

/** Distance per year, month or day. A year or month opens, and a day moves the playhead there. */
export function PeriodChart({ view }: { view: JourneyView }) {
  /** The opened year and month, from the outside in. */
  const [path, setPath] = useState<Period[]>([]);
  const [pointed, setPointed] = useState<Period | null>(null);
  const list = useRef<HTMLUListElement>(null);

  const days = useMemo(() => totalDays(view.items), [view]);
  const open = path[path.length - 1];
  const periods = useMemo(
    () => buildPeriods(days, open ?? view.range, open ? FINER[open.level] : levelFor(view.range)),
    [days, open, view],
  );
  const farthest = periods.reduce((max, { meters }) => Math.max(max, meters), 1);

  const current = usePlaybackStore((state) => {
    const item = view.items[itemAt(view.schedule, state.seconds)];
    const day = localDay(item.start, item.utcOffsetMinutes);
    return periods.findIndex(({ fromDay, toDay }) => fromDay <= day && day <= toDay);
  });

  useEffect(() => {
    // Not scrollIntoView, because it could also scroll the window.
    const bar = list.current?.children[current];
    if (!list.current || !(bar instanceof HTMLElement)) return;
    const { scrollLeft, clientWidth } = list.current;
    const [start, end] = [bar.offsetLeft, bar.offsetLeft + bar.offsetWidth];
    if (start < scrollLeft) list.current.scrollLeft = start;
    else if (end > scrollLeft + clientWidth) list.current.scrollLeft = end - clientWidth;
  }, [current, periods]);

  const choose = (period: Period) => {
    if (period.level === 'day') return seekTo(view.schedule.seconds[period.itemIndex!]);
    setPath([...path, period]);
    setPointed(null);
  };
  const shown = pointed ?? periods[current];

  return (
    <section
      aria-label={copy.periods.title}
      data-periods
      className="flex min-w-0 basis-full flex-col gap-1 short:@max-md:hidden"
    >
      <div className="flex min-h-7 flex-wrap items-center justify-between gap-x-3 text-xs">
        <nav aria-label={copy.periods.path} className="-ml-2 flex items-center">
          {[null, ...path].map((period, i) => {
            const name = period ? formatPeriod(period) : formatRange(view.range);
            const isLast = i === path.length;
            return (
              <span key={i} className="flex items-center">
                {i > 0 && <ChevronRight aria-hidden className="size-3 text-muted-foreground" />}
                {isLast ? (
                  <span aria-current="true" className="px-2 font-medium">
                    {name}
                  </span>
                ) : (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="px-2 text-xs text-muted-foreground"
                    onClick={() => setPath(path.slice(0, i))}
                  >
                    {name}
                  </Button>
                )}
              </span>
            );
          })}
        </nav>
        <p aria-hidden className="text-muted-foreground tabular-nums">
          {shown && copy.periods.bar(formatPeriod(shown), formatKm(shown.meters))}
        </p>
      </div>
      <ul
        ref={list}
        className="relative flex overflow-x-auto overscroll-x-contain pb-2 [scrollbar-width:thin]"
        onPointerLeave={() => setPointed(null)}
      >
        {periods.map((period, i) => {
          const isEmpty = period.itemIndex === null;
          const [tick, group] = formatTick(period, i === 0 && !open);
          return (
            <li key={period.fromDay} className="min-w-7 flex-1 pointer-coarse:min-w-11">
              <button
                type="button"
                disabled={isEmpty}
                aria-current={i === current || undefined}
                aria-label={copy.periods.bar(
                  formatPeriod(period),
                  isEmpty ? copy.periods.empty : formatKm(period.meters),
                )}
                onClick={() => choose(period)}
                onPointerEnter={() => setPointed(isEmpty ? null : period)}
                onFocus={() => setPointed(period)}
                onBlur={() => setPointed(null)}
                className="group flex w-full cursor-pointer flex-col items-center gap-1 rounded-md px-0.5 pt-1 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset disabled:cursor-default"
              >
                <span className="flex h-12 short:h-8 w-full max-w-12 items-end border-b border-border">
                  {!isEmpty && (
                    <span
                      className={cn(
                        'w-full rounded-t-sm transition-colors',
                        i === current
                          ? 'bg-foreground'
                          : 'bg-muted-foreground/45 group-hover:bg-muted-foreground/80',
                      )}
                      style={{
                        // The cube root keeps a normal day visible next to a day with a flight.
                        height: `${Math.max(MIN_BAR_PERCENT, Math.cbrt(period.meters / farthest) * 100)}%`,
                      }}
                    />
                  )}
                </span>
                <span
                  className={cn(
                    'text-xs leading-3.5 whitespace-nowrap tabular-nums',
                    i === current ? 'font-medium text-foreground' : 'text-muted-foreground',
                    isEmpty && 'opacity-50',
                  )}
                >
                  {tick}
                  {!open && period.level !== 'year' && (
                    <span className="block h-3.5 text-muted-foreground">{group}</span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

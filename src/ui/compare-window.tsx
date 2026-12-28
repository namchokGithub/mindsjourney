import { ArrowLeft, CalendarX2, Maximize2, X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { copy } from '@/copy';
import { yearOf } from '@/domain/time';
import type { DayRange } from '@/domain/types';
import { cn } from '@/lib/utils';
import {
  type Comparison,
  daysBefore,
  isSameRange,
  rangesOf,
  startWith,
  suggest,
} from '@/view/compare-ranges';
import { COMPARE_METRICS, type CompareMetric, buildSeries } from '@/view/compare-series';
import { requestDays, requestTotals, useViewStore } from '@/view/store';
import type { JourneyView } from '@/view/types';
import { CompareChart } from './compare-chart';
import { ComparePeriods } from './compare-periods';
import { StatCards, TransportBars } from './compare-totals';
import {
  formatCount,
  formatKm,
  formatMonth,
  formatPercentChange,
  formatRange,
  formatShortDate,
} from './format';
import { Picker, SEGMENT, SEGMENTS } from './picker';

const lengthOf = ({ fromDay, toDay }: DayRange) => toDay - fromDay + 1;

/** The other period in a sentence. */
function nameOther({ mode }: Comparison, [primary, other]: DayRange[]): string {
  if (mode === 'year') return copy.compare.than.unit(String(yearOf(other.fromDay)));
  if (mode === 'month') return copy.compare.than.unit(formatMonth(other.fromDay));
  return isSameRange(other, daysBefore(primary))
    ? copy.compare.than.previous(formatCount(lengthOf(other)))
    : copy.compare.than.custom(formatRange(other));
}

function headline(now: number, before: number, other: string): string {
  if (formatPercentChange(now, before) === copy.compare.same || now === before)
    return copy.compare.asFar(other);
  const difference = formatKm(Math.abs(now - before));
  return now > before
    ? copy.compare.farther(difference, other)
    : copy.compare.lessFar(difference, other);
}

/** Why the two periods are not a fair match, or null. */
function warningFor(ranges: DayRange[], extent: DayRange): string | null {
  const isPartial = ranges.some(
    ({ fromDay, toDay }) => fromDay < extent.fromDay || toDay > extent.toDay,
  );
  if (isPartial) return copy.compare.partial(formatRange(extent));
  const [now, before] = ranges.map(lengthOf);
  // The same dates of two years differ by a day around the end of February.
  return Math.abs(now - before) > 1
    ? copy.compare.lengths(formatCount(now), formatCount(before))
    : null;
}

function describe({ mode, ranges: [primary, other] }: Comparison, current: DayRange): string {
  if (mode === 'year')
    return copy.compare.suggest.years(yearOf(primary.toDay), yearOf(other.toDay));
  return isSameRange(primary, current)
    ? copy.compare.suggest.dates(formatRange(other))
    : copy.compare.suggest.recent(lengthOf(primary));
}

function Empty({
  missing,
  primary,
  extent,
  suggestions,
  onChoose,
}: {
  missing: DayRange;
  primary: DayRange;
  extent: DayRange;
  suggestions: Comparison[];
  onChoose: (comparison: Comparison) => void;
}) {
  return (
    <div
      role="status"
      className="flex flex-1 flex-col items-center justify-center gap-2 px-4 py-10 text-center"
    >
      <CalendarX2 aria-hidden className="mb-1 size-8 text-muted-foreground" />
      <p className="text-base font-medium">{copy.compare.empty(formatRange(missing))}</p>
      <p className="max-w-sm text-muted-foreground">
        {copy.compare.emptyHint(formatRange(extent))}
      </p>
      <div className="mt-3 flex flex-wrap justify-center gap-2">
        {suggestions.map((suggestion, i) => (
          <Button
            key={i}
            variant={i === 0 ? 'default' : 'secondary'}
            onClick={() => onChoose(suggestion)}
          >
            {describe(suggestion, primary)}
          </Button>
        ))}
      </div>
    </div>
  );
}

/**
 * Two periods next to each other. The overview has the numbers and a small chart. The chart alone
 * fills the window.
 */
export default function CompareWindow({
  view,
  extent,
  onClose,
}: {
  view: JourneyView;
  extent: DayRange;
  onClose: () => void;
}) {
  const { days, compared, isUpdating } = useViewStore();
  const [chosen, setChosen] = useState<Comparison | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);
  const [metric, setMetric] = useState<CompareMetric>('meters');
  const [isRunning, setIsRunning] = useState(true);
  const content = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!days) requestDays();
  }, [days]);

  // It starts with the dates of the globe. After that the globe keeps its own.
  const comparison = useMemo(
    () => days && (chosen ?? startWith(view.range, extent, days)),
    [days, chosen, view.range, extent],
  );
  const ranges = useMemo(() => comparison && rangesOf(comparison, extent), [comparison, extent]);
  useEffect(() => {
    // A new view can come from an import, which changes the totals of every date range.
    if (ranges) requestTotals(ranges);
  }, [view, ranges]);

  const series = useMemo(
    () => days && ranges && buildSeries(days, ranges, extent, metric, isRunning),
    [days, ranges, extent, metric, isRunning],
  );
  const isCurrent = ranges && compared?.ranges.every((range, i) => isSameRange(range, ranges[i]));
  const [now, before] = isCurrent ? compared!.totals : [];
  const missing = ranges?.find((_, i) => isCurrent && compared!.totals[i].daysWithData === 0);
  const warning = ranges && warningFor(ranges, extent);
  const startOnSameDate =
    ranges !== null && formatShortDate(ranges[0].fromDay) === formatShortDate(ranges[1].fromDay);
  const showsChart = isExpanded && !missing;

  const chart = series && (
    <CompareChart
      series={series}
      metric={metric}
      isRunning={isRunning}
      isSameDates={startOnSameDate}
      className={showsChart ? 'min-h-64 flex-1' : 'h-72'}
    />
  );
  const metricPicker = (
    <Picker
      title={copy.compare.metric}
      names={COMPARE_METRICS}
      current={metric}
      onChoose={setMetric}
      className={cn(SEGMENTS, 'auto-cols-fr grid-flow-col')}
      itemClassName={cn(SEGMENT, 'min-h-8 px-2.5 whitespace-nowrap pointer-coarse:min-h-11')}
    >
      {(name) => copy.compare.metrics[name]}
    </Picker>
  );

  return (
    <Dialog.Root open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 animate-in bg-black/60 fade-in-0 motion-reduce:animate-none" />
        <Dialog.Content
          ref={content}
          aria-describedby={undefined}
          onEscapeKeyDown={(event) => {
            if (!showsChart) return;
            // The first Escape leads back to the overview.
            event.preventDefault();
            setIsExpanded(false);
          }}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            content.current?.focus();
          }}
          className={cn(
            'panel fixed inset-0 z-50 flex animate-in flex-col rounded-none border-0 bg-card pt-[max(0.5rem,env(safe-area-inset-top))] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] text-sm outline-none fade-in-0 max-sm:slide-in-from-bottom-8 motion-reduce:animate-none',
            !showsChart &&
              'roomy:inset-x-6 roomy:top-1/2 roomy:bottom-auto roomy:mx-auto roomy:h-[min(48rem,90dvh)] roomy:max-w-5xl roomy:-translate-y-1/2 roomy:rounded-xl roomy:border',
          )}
        >
          <div className="flex items-center gap-2 border-b border-border px-4 pb-2 roomy:px-5">
            {showsChart && (
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label={copy.compare.collapse}
                onClick={() => setIsExpanded(false)}
                className="-ml-1.5"
              >
                <ArrowLeft />
              </Button>
            )}
            <Dialog.Title className="flex-1 text-base font-semibold">
              {copy.compare.heading}
            </Dialog.Title>
            <Dialog.Close asChild>
              <Button size="icon-sm" variant="ghost" aria-label={copy.compare.close}>
                <X />
              </Button>
            </Dialog.Close>
          </div>

          <div
            aria-busy={isUpdating}
            className={cn(
              'flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto overscroll-contain p-4 transition-opacity [scrollbar-color:var(--input)_transparent] [scrollbar-width:thin] roomy:p-5',
              isUpdating && 'opacity-60',
            )}
          >
            {comparison && days && (
              <ComparePeriods
                comparison={comparison}
                extent={extent}
                days={days}
                onChange={setChosen}
              />
            )}
            {missing && comparison && days ? (
              <Empty
                missing={missing}
                primary={comparison.ranges[0]}
                extent={extent}
                suggestions={suggest(comparison, extent, days)}
                onChoose={setChosen}
              />
            ) : !now || !before || !chart || !comparison || !ranges ? (
              <p role="status" className="py-10 text-center text-muted-foreground">
                {copy.loading}
              </p>
            ) : showsChart ? (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  {metricPicker}
                  <Picker
                    title={copy.compare.lines}
                    names={['running', 'each']}
                    current={isRunning ? 'running' : 'each'}
                    onChoose={(name) => setIsRunning(name === 'running')}
                    className={cn(SEGMENTS, 'auto-cols-fr grid-flow-col')}
                    itemClassName={cn(
                      SEGMENT,
                      'min-h-8 px-2.5 whitespace-nowrap pointer-coarse:min-h-11',
                    )}
                  >
                    {(name) =>
                      name === 'running' ? copy.compare.running : copy.compare.each[series.step]
                    }
                  </Picker>
                </div>
                {chart}
                {warning && <p className="text-xs text-muted-foreground">{warning}</p>}
              </>
            ) : (
              <>
                <div>
                  <p className="text-lg leading-snug font-semibold text-balance">
                    {headline(now.meters, before.meters, nameOther(comparison, ranges))}
                  </p>
                  {warning && <p className="mt-1 text-xs text-muted-foreground">{warning}</p>}
                </div>
                <div className="grid gap-5 lg:grid-cols-[23rem_1fr]">
                  <StatCards now={now} before={before} />
                  <section className="flex min-w-0 flex-col gap-3">
                    <div className="flex items-center justify-between gap-2">
                      {metricPicker}
                      <Button
                        size="sm"
                        variant="secondary"
                        aria-label={copy.compare.expand}
                        onClick={() => setIsExpanded(true)}
                      >
                        <Maximize2 />
                        <span className="max-sm:hidden">{copy.compare.expandShort}</span>
                      </Button>
                    </div>
                    {chart}
                  </section>
                </div>
                <section>
                  <h3 className="mb-3 font-medium">{copy.compare.transport}</h3>
                  <TransportBars now={now} before={before} />
                </section>
              </>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

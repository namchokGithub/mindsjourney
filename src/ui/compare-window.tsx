import { ArrowLeft, CalendarX2, Maximize2, X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { copy } from '@/copy';
import { yearOf } from '@/domain/time';
import type { DayRange } from '@/domain/types';
import { cn } from '@/lib/utils';
import {
  type ComparePair,
  type CompareWith,
  comparableYears,
  defaultFor,
  isYear,
  rangeFor,
  suggestPairs,
} from '@/view/compare-ranges';
import { COMPARE_METRICS, type CompareMetric, buildSeries } from '@/view/compare-series';
import { requestDays, requestTotals, setRange, useViewStore } from '@/view/store';
import type { JourneyView } from '@/view/types';
import { CompareChart } from './compare-chart';
import { ComparePeriods } from './compare-periods';
import { StatCards, TransportBars } from './compare-totals';
import { formatCount, formatKm, formatPercentChange, formatRange } from './format';
import { Picker, SEGMENT, SEGMENTS } from './picker';

const lengthOf = ({ fromDay, toDay }: DayRange) => toDay - fromDay + 1;
const isSame = (a: DayRange, b: DayRange) => a.fromDay === b.fromDay && a.toDay === b.toDay;

/** The other period in a sentence. */
function nameOther(compareWith: CompareWith, range: DayRange): string {
  if (compareWith === 'previous') return copy.compare.than.previous(formatCount(lengthOf(range)));
  if (isYear(compareWith)) return copy.compare.than.year(compareWith.year);
  return copy.compare.than.custom(formatRange(compareWith));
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

function describePair({ range, compareWith }: ComparePair, isSelected: boolean): string {
  if (!isYear(compareWith)) return copy.compare.suggest.recent(lengthOf(range));
  if (isSelected) return copy.compare.sameDates(compareWith.year);
  return copy.compare.suggest.years(yearOf(range.toDay), compareWith.year);
}

function Empty({
  missing,
  range,
  extent,
  pairs,
  onChoose,
}: {
  missing: DayRange;
  range: DayRange;
  extent: DayRange;
  pairs: ComparePair[];
  onChoose: (pair: ComparePair) => void;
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
        {pairs.map((pair, i) => (
          <Button
            key={i}
            variant={i === 0 ? 'default' : 'secondary'}
            onClick={() => onChoose(pair)}
          >
            {describePair(pair, isSame(pair.range, range))}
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
  const [chosen, setChosen] = useState<CompareWith | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);
  const [metric, setMetric] = useState<CompareMetric>('meters');
  const [isRunning, setIsRunning] = useState(true);
  const content = useRef<HTMLDivElement>(null);
  const { range } = view;

  useEffect(() => {
    if (!days) requestDays();
  }, [days]);

  const years = useMemo(() => comparableYears(range, days ?? []), [range, days]);
  // New dates can leave the chosen year without records.
  const isGone = chosen !== null && isYear(chosen) && !years.includes(chosen.year);
  const compareWith = chosen && !isGone ? chosen : defaultFor(range, days ?? []);
  const { fromDay, toDay } = rangeFor(compareWith, range);
  const hasDays = days !== null;
  useEffect(() => {
    // Without the days the default is only a guess. A new view can come from an import.
    if (hasDays) requestTotals({ fromDay, toDay });
  }, [view, hasDays, fromDay, toDay]);

  const series = useMemo(
    () => days && buildSeries(days, [range, { fromDay, toDay }], extent, metric, isRunning),
    [days, range, fromDay, toDay, extent, metric, isRunning],
  );
  const other = { fromDay, toDay };
  const now = view.statistics;
  const before = compared && isSame(compared.range, other) ? compared.totals : null;
  let missing: DayRange | null = null;
  if (now.daysWithData === 0) missing = range;
  else if (before?.daysWithData === 0) missing = other;
  const warning = warningFor([range, other], extent);
  const showsChart = isExpanded && !missing;

  const chart = series && (
    <CompareChart
      series={series}
      metric={metric}
      isRunning={isRunning}
      isSameDates={isYear(compareWith)}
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
              {copy.compare.title}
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
            <ComparePeriods
              range={range}
              extent={extent}
              years={years}
              compareWith={compareWith}
              onChoose={setChosen}
            />
            {missing && days ? (
              <Empty
                missing={missing}
                range={range}
                extent={extent}
                pairs={suggestPairs(range, extent, days)}
                onChoose={(pair) => {
                  setChosen(pair.compareWith);
                  if (!isSame(pair.range, range)) setRange(pair.range);
                }}
              />
            ) : !before || !chart ? (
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
                    {headline(now.meters, before.meters, nameOther(compareWith, range))}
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

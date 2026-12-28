import { Check, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { Checkbox } from 'radix-ui';
import { type ReactNode, useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { copy } from '@/copy';
import { addMonths, firstOfYear, yearOf } from '@/domain/time';
import type { DayRange } from '@/domain/types';
import { COMPARE_COLORS } from '@/globe/palette';
import { cn } from '@/lib/utils';
import type { JourneyDay } from '@/statistics/journey-days';
import {
  COMPARE_MODES,
  type CompareUnit,
  type Comparison,
  changeMode,
  changeRange,
  daysBefore,
  isSameRange,
  rangesOf,
  sameDates,
  unitAt,
  unitsWith,
} from '@/view/compare-ranges';
import { DayInput } from './day-input';
import {
  formatCount,
  formatMonth,
  formatRange,
  formatShortMonth,
  formatShortRange,
} from './format';
import { Picker } from './picker';

const OPTION =
  'h-9 cursor-pointer rounded-md px-2 tabular-nums outline-none hover:bg-white/8 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset disabled:pointer-events-none disabled:opacity-30 aria-pressed:bg-primary aria-pressed:font-medium aria-pressed:text-primary-foreground pointer-coarse:h-11';

const lengthOf = ({ fromDay, toDay }: DayRange) => toDay - fromDay + 1;

/** Such as "Jan – Dec" for a whole year, or the dates that count. */
function describeDates(mode: Comparison['mode'], range: DayRange): string {
  if (mode === 'custom') return copy.compare.days(formatCount(lengthOf(range)));
  if (mode === 'year' && isSameRange(range, unitAt('year', range.fromDay)))
    return `${formatShortMonth(range.fromDay)} – ${formatShortMonth(range.toDay)}`;
  return formatShortRange(range);
}

function nameOf(mode: Comparison['mode'], range: DayRange): string {
  if (mode === 'year') return String(yearOf(range.fromDay));
  return mode === 'month' ? formatMonth(range.fromDay) : formatRange(range);
}

/** A card that shows a period and opens the choice of another one. */
function PeriodCard({
  index,
  name,
  dates,
  children,
}: {
  index: number;
  name: string;
  dates: string;
  children: (close: () => void) => ReactNode;
}) {
  const id = useId();
  const [isOpen, setIsOpen] = useState(false);
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span id={id} className="text-xs text-muted-foreground">
        {copy.compare.sides[index]}
      </span>
      <Popover open={isOpen} onOpenChange={setIsOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={`${copy.compare.sides[index]}: ${name}, ${dates}`}
            className="group flex w-full cursor-pointer items-center gap-2 rounded-lg border border-input px-3 py-2.5 text-left outline-none hover:bg-white/5 focus-visible:ring-2 focus-visible:ring-ring aria-expanded:bg-white/5"
          >
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2">
                <span
                  aria-hidden
                  className="size-2 shrink-0 rounded-full"
                  style={{ background: COMPARE_COLORS[index] }}
                />
                <span className="text-sm leading-tight font-semibold tabular-nums sm:text-base">
                  {name}
                </span>
              </span>
              <span className="mt-0.5 block text-xs text-muted-foreground tabular-nums">
                {dates}
              </span>
            </span>
            <ChevronDown
              aria-hidden
              className="size-4 shrink-0 text-muted-foreground transition-transform group-aria-expanded:rotate-180 motion-reduce:transition-none"
            />
          </button>
        </PopoverTrigger>
        <PopoverContent
          align={index === 0 ? 'start' : 'end'}
          aria-labelledby={id}
          className="max-h-(--radix-popover-content-available-height) w-72 max-w-[calc(100vw-2rem)] overflow-y-auto"
        >
          {children(() => setIsOpen(false))}
        </PopoverContent>
      </Popover>
    </div>
  );
}

/** The years or months of the timeline. Those without records cannot be chosen. */
function UnitChoice({
  unit,
  days,
  value,
  onChoose,
}: {
  unit: CompareUnit;
  days: JourneyDay[];
  value: DayRange;
  onChoose: (range: DayRange) => void;
}) {
  const units = unitsWith(unit, days);
  const [year, setYear] = useState(yearOf(value.fromDay));
  if (unit === 'year')
    return (
      <div className="fade-more grid max-h-54 shrink-0 grid-cols-3 gap-1 overflow-y-auto overscroll-contain [scrollbar-width:thin]">
        {units.map((range) => (
          <button
            key={range.fromDay}
            type="button"
            aria-pressed={isSameRange(range, value)}
            onClick={() => onChoose(range)}
            className={OPTION}
          >
            {yearOf(range.fromDay)}
          </button>
        ))}
      </div>
    );
  const [last, first] = [units[0], units[units.length - 1]].map((range) =>
    range ? yearOf(range.fromDay) : year,
  );
  return (
    <>
      <div className="flex items-center justify-between">
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={copy.range.previous.year}
          disabled={year <= first}
          onClick={() => setYear(year - 1)}
        >
          <ChevronLeft />
        </Button>
        <span aria-live="polite" className="font-medium tabular-nums">
          {year}
        </span>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={copy.range.next.year}
          disabled={year >= last}
          onClick={() => setYear(year + 1)}
        >
          <ChevronRight />
        </Button>
      </div>
      <div className="grid grid-cols-3 gap-1">
        {Array.from({ length: 12 }, (_, i) => unitAt('month', addMonths(firstOfYear(year), i))).map(
          (range) => (
            <button
              key={range.fromDay}
              type="button"
              aria-label={formatMonth(range.fromDay)}
              aria-pressed={isSameRange(range, value)}
              disabled={!units.some((each) => isSameRange(each, range))}
              onClick={() => onChoose(range)}
              className={OPTION}
            >
              {formatShortMonth(range.fromDay)}
            </button>
          ),
        )}
      </div>
    </>
  );
}

function DatesChoice({
  value,
  extent,
  isFixedLength,
  shortcuts,
  onChoose,
  onClose,
}: {
  value: DayRange;
  extent: DayRange;
  /** The end follows from the other period. */
  isFixedLength: boolean;
  shortcuts: { name: string; range: DayRange }[];
  onChoose: (range: DayRange) => void;
  onClose: () => void;
}) {
  return (
    <>
      {shortcuts.length > 0 && (
        <div className="fade-more flex max-h-40 shrink-0 flex-col gap-1 overflow-y-auto overscroll-contain [scrollbar-width:thin]">
          {shortcuts.map(({ name, range }) => (
            <button
              key={name}
              type="button"
              aria-pressed={isSameRange(range, value)}
              onClick={() => {
                onClose();
                onChoose(range);
              }}
              className={cn(OPTION, 'shrink-0 text-left')}
            >
              {name}
            </button>
          ))}
        </div>
      )}
      <div className="grid shrink-0 grid-cols-2 gap-3">
        <DayInput
          edge="from"
          label={copy.range.from}
          day={value.fromDay}
          min={Math.min(extent.fromDay, value.fromDay)}
          max={isFixedLength ? extent.toDay : value.toDay}
          onChange={(fromDay) => onChoose({ ...value, fromDay })}
        />
        {isFixedLength ? (
          <p className="flex flex-col gap-1.5 text-xs text-muted-foreground">
            {copy.range.to}
            <span className="flex h-8 items-center text-sm text-foreground tabular-nums pointer-coarse:h-11">
              {formatRange({ fromDay: value.toDay, toDay: value.toDay })}
            </span>
          </p>
        ) : (
          <DayInput
            edge="to"
            label={copy.range.to}
            day={value.toDay}
            min={value.fromDay}
            max={Math.max(extent.toDay, value.toDay)}
            onChange={(toDay) => onChoose({ ...value, toDay })}
          />
        )}
      </div>
    </>
  );
}

/** The two periods: whole years, whole months, or any dates. */
export function ComparePeriods({
  comparison,
  extent,
  days,
  onChange,
}: {
  comparison: Comparison;
  extent: DayRange;
  days: JourneyDay[];
  onChange: (comparison: Comparison) => void;
}) {
  const id = useId();
  const { mode, isEquivalent } = comparison;
  const ranges = rangesOf(comparison, extent);
  const [primary] = ranges;
  const shortcuts = [
    ...sameDates(primary, days).map((range) => ({
      name: copy.compare.sameDates(yearOf(range.toDay)),
      range,
    })),
    { name: copy.compare.previous(formatCount(lengthOf(primary))), range: daysBefore(primary) },
  ];
  return (
    <div className="flex flex-col gap-3">
      <Picker
        title={copy.compare.modesLabel}
        names={COMPARE_MODES}
        current={mode}
        onChoose={(next) => onChange(changeMode(comparison, next, extent, days))}
        className="flex gap-1"
        itemClassName="min-h-8 rounded-full px-3.5 text-sm text-muted-foreground transition-colors hover:text-foreground data-[state=on]:bg-secondary data-[state=on]:font-medium data-[state=on]:text-foreground pointer-coarse:min-h-11"
      >
        {(name) => copy.compare.modes[name]}
      </Picker>
      <div className="grid grid-cols-2 gap-2">
        {ranges.map((range, index) => {
          const choose = (next: DayRange) => onChange(changeRange(comparison, index, next));
          return (
            <PeriodCard
              key={index}
              index={index}
              name={nameOf(mode, range)}
              dates={describeDates(mode, range)}
            >
              {(close) =>
                mode === 'custom' ? (
                  <DatesChoice
                    value={range}
                    extent={extent}
                    isFixedLength={isEquivalent && index === 1}
                    shortcuts={index === 1 ? shortcuts : []}
                    onChoose={choose}
                    onClose={close}
                  />
                ) : (
                  <UnitChoice
                    unit={mode}
                    days={days}
                    value={comparison.ranges[index]}
                    onChoose={(next) => {
                      close();
                      choose(next);
                    }}
                  />
                )
              }
            </PeriodCard>
          );
        })}
      </div>
      <div className="flex items-start gap-2.5">
        <Checkbox.Root
          id={id}
          checked={isEquivalent}
          // Custom dates keep the length that they had.
          onCheckedChange={(checked) =>
            onChange({
              ...comparison,
              ranges: mode === 'custom' ? ranges : comparison.ranges,
              isEquivalent: checked === true,
            })
          }
          className="relative mt-px grid size-4.5 shrink-0 cursor-pointer place-items-center rounded-full border border-muted-foreground text-primary-foreground outline-none after:absolute after:-inset-3 focus-visible:ring-2 focus-visible:ring-ring data-[state=checked]:border-primary data-[state=checked]:bg-primary"
        >
          <Checkbox.Indicator>
            <Check aria-hidden className="size-3" strokeWidth={3} />
          </Checkbox.Indicator>
        </Checkbox.Root>
        <label htmlFor={id} className="cursor-pointer">
          {copy.compare.equivalent}
          <span className="block text-xs text-muted-foreground">
            {copy.compare.equivalentHint[mode]}
          </span>
        </label>
      </div>
    </div>
  );
}

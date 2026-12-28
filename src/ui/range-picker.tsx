import { CalendarDays, Grid3x3 } from 'lucide-react';
import { Popover as PopoverPrimitive } from 'radix-ui';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { copy } from '@/copy';
import type { DayRange } from '@/domain/types';
import { yearsIn } from '@/domain/time';
import { setRange, useViewStore } from '@/view/store';
import { DayInput } from './day-input';
import { formatRange, formatShortRange } from './format';

function RangeButtons({
  label,
  options,
  range,
}: {
  label: string;
  options: { label: string; range: DayRange }[];
  range: DayRange;
}) {
  return (
    <div role="group" aria-label={label} className="flex shrink-0 flex-wrap gap-1.5">
      {options.map((option) => {
        const isActive =
          option.range.fromDay === range.fromDay && option.range.toDay === range.toDay;
        return (
          <Button
            key={option.label}
            size="sm"
            variant={isActive ? 'default' : 'secondary'}
            aria-pressed={isActive}
            onClick={() => setRange(option.range)}
            className="tabular-nums"
          >
            {option.label}
          </Button>
        );
      })}
    </div>
  );
}

export function RangePicker({
  range: shownRange,
  extent,
  onOpenCalendar,
}: {
  range: DayRange;
  extent: DayRange;
  onOpenCalendar?: () => void;
}) {
  // The choice shows at once, also while the globe still has the old dates.
  const range = useViewStore((state) => state.range) ?? shownRange;
  const years = yearsIn(extent).map(({ year, range }) => ({ label: String(year), range }));
  const presets = copy.range.presets.map(({ days, label }) => ({
    label,
    range: { fromDay: Math.max(extent.fromDay, extent.toDay - days + 1), toDay: extent.toDay },
  }));
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="min-w-0 shrink max-[350px]:px-0.5 max-[350px]:text-xs"
          data-tour="dates"
          aria-label={`${copy.range.label}: ${formatRange(range)}`}
        >
          <CalendarDays className="max-sm:hidden" />
          <span className="truncate tabular-nums max-[380px]:hidden">{formatRange(range)}</span>
          <span className="truncate tabular-nums min-[380px]:hidden">
            {formatShortRange(range)}
          </span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="max-h-(--radix-popover-content-available-height) w-72 max-w-[calc(100vw-2rem)] overflow-y-auto"
      >
        <RangeButtons label={copy.range.presetsLabel} options={presets} range={range} />
        <RangeButtons label={copy.range.years} options={years} range={range} />
        <div className="grid grid-cols-2 gap-3">
          <DayInput
            edge="from"
            label={copy.range.from}
            day={range.fromDay}
            min={extent.fromDay}
            max={range.toDay}
            onChange={(fromDay) => setRange({ ...range, fromDay })}
          />
          <DayInput
            edge="to"
            label={copy.range.to}
            day={range.toDay}
            min={range.fromDay}
            max={extent.toDay}
            onChange={(toDay) => setRange({ ...range, toDay })}
          />
        </div>
        {onOpenCalendar && (
          <PopoverPrimitive.Close asChild>
            <Button size="sm" variant="secondary" onClick={onOpenCalendar}>
              <Grid3x3 />
              {copy.calendar.title}
            </Button>
          </PopoverPrimitive.Close>
        )}
      </PopoverContent>
    </Popover>
  );
}

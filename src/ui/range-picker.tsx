import { CalendarDays, Grid3x3 } from 'lucide-react';
import { Popover as PopoverPrimitive } from 'radix-ui';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { copy } from '@/copy';
import type { DayRange } from '@/domain/types';
import { setRange } from '@/view/store';
import { DayInput } from './day-input';
import { formatRange, formatShortRange } from './format';

export function RangePicker({
  range,
  extent,
  onOpenCalendar,
}: {
  range: DayRange;
  extent: DayRange;
  onOpenCalendar?: () => void;
}) {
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
      <PopoverContent align="end" className="w-72 max-w-[calc(100vw-2rem)]">
        <div className="flex flex-wrap gap-1.5">
          {presets.map((preset) => {
            const isActive =
              preset.range.fromDay === range.fromDay && preset.range.toDay === range.toDay;
            return (
              <Button
                key={preset.label}
                size="sm"
                variant={isActive ? 'default' : 'secondary'}
                aria-pressed={isActive}
                onClick={() => setRange(preset.range)}
              >
                {preset.label}
              </Button>
            );
          })}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <DayInput
            label={copy.range.from}
            day={range.fromDay}
            min={extent.fromDay}
            max={range.toDay}
            onChange={(fromDay) => setRange({ ...range, fromDay })}
          />
          <DayInput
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

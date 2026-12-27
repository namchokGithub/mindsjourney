import { CalendarDays } from 'lucide-react';
import { useId } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { copy } from '@/copy';
import { dayToIso, isoToDay } from '@/domain/time';
import type { DayRange } from '@/domain/types';
import { setRange } from '@/view/store';
import { formatRange } from './format';

function DayInput({
  label,
  day,
  min,
  max,
  onChange,
}: {
  label: string;
  day: number;
  min: number;
  max: number;
  onChange: (day: number) => void;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </label>
      <Input
        key={day}
        id={id}
        type="date"
        defaultValue={dayToIso(day)}
        min={dayToIso(min)}
        max={dayToIso(max)}
        onChange={(event) => {
          const next = isoToDay(event.target.value);
          // A year that is still being typed is outside the range.
          if (next !== null && next >= min && next <= max) onChange(next);
        }}
      />
    </div>
  );
}

export function RangePicker({ range, extent }: { range: DayRange; extent: DayRange }) {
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
          className="min-w-0 shrink"
          aria-label={`${copy.range.label}: ${formatRange(range)}`}
        >
          <CalendarDays />
          <span className="truncate tabular-nums">{formatRange(range)}</span>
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
      </PopoverContent>
    </Popover>
  );
}

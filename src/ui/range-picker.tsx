import { CalendarDays, Grid3x3 } from 'lucide-react';
import { Popover as PopoverPrimitive } from 'radix-ui';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { copy } from '@/copy';
import type { DayRange } from '@/domain/types';
import { yearsIn } from '@/domain/time';
import { cn } from '@/lib/utils';
import { setRange, useViewStore } from '@/view/store';
import { DayInput } from './day-input';
import { formatRange, formatShortRange } from './format';
import { Picker, SEGMENT, SEGMENTS } from './picker';

type Option = { name: string; range: DayRange };

/** Different choices can mean the same days in a short timeline. Those that repeat others stay out. */
function findOptions(extent: DayRange): { presets: Option[]; years: Option[] } {
  const length = extent.toDay - extent.fromDay + 1;
  const presets = copy.range.presets
    .filter(({ days }) => days === Infinity || days < length)
    .map(({ days, label }) => ({
      name: label,
      range: { fromDay: Math.max(extent.fromDay, extent.toDay - days + 1), toDay: extent.toDay },
    }));
  const years = yearsIn(extent).map(({ year, range }) => ({ name: String(year), range }));
  return { presets, years: years.length > 1 ? years : [] };
}

function RangeOptions({
  title,
  options,
  current,
  className,
}: {
  title: string;
  options: Option[];
  current: Option | undefined;
  className: string;
}) {
  return (
    <Picker
      title={title}
      names={options.map(({ name }) => name)}
      current={current && options.includes(current) ? current.name : ''}
      onChoose={(chosen) => setRange(options.find(({ name }) => name === chosen)!.range)}
      className={cn(SEGMENTS, 'shrink-0', className)}
      itemClassName={cn(
        SEGMENT,
        'min-h-8 px-1.5 whitespace-nowrap tabular-nums focus-visible:ring-inset data-[state=on]:bg-primary data-[state=on]:text-primary-foreground pointer-coarse:min-h-11',
      )}
    >
      {(name) => name}
    </Picker>
  );
}

/** Opens the list with the chosen year in view. */
function showChosen(list: HTMLDivElement | null) {
  const chosen = list?.querySelector('[data-state=on]');
  if (!list || !chosen) return;
  const [outer, inner] = [list.getBoundingClientRect(), chosen.getBoundingClientRect()];
  if (inner.bottom > outer.bottom) list.scrollTop += inner.bottom - outer.bottom + inner.height;
}

export function RangePicker({
  range: shownRange,
  extent,
  onOpenCalendar,
  className,
}: {
  range: DayRange;
  extent: DayRange;
  onOpenCalendar?: () => void;
  className?: string;
}) {
  // The choice shows at once, also while the globe still has the old dates.
  const range = useViewStore((state) => state.range) ?? shownRange;
  const { presets, years } = findOptions(extent);
  // One at most, also when a year and a preset are the same days.
  const current = [...presets, ...years].find(
    (option) => option.range.fromDay === range.fromDay && option.range.toDay === range.toDay,
  );
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className={cn('min-w-0 shrink max-[350px]:px-0.5 max-[350px]:text-xs', className)}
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
        <RangeOptions
          title={copy.range.presetsLabel}
          options={presets}
          current={current}
          className="auto-cols-auto grid-flow-col"
        />
        {years.length > 0 && (
          <div className="flex shrink-0 flex-col gap-1.5">
            <span aria-hidden className="text-xs text-muted-foreground">
              {copy.range.year}
            </span>
            {/* Half of the fourth row looks out, so that a long list shows that it goes on. */}
            <div
              ref={showChosen}
              className="fade-more max-h-29 overflow-y-auto overscroll-contain rounded-lg [scrollbar-width:thin] pointer-coarse:max-h-41"
            >
              <RangeOptions
                title={copy.range.year}
                options={years}
                current={current}
                className="grid-cols-4"
              />
            </div>
          </div>
        )}
        <div className="grid shrink-0 grid-cols-2 gap-3">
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

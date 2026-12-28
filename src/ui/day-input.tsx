import { CalendarDays } from 'lucide-react';
import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { addMonths } from '@/domain/time';
import { Calendar, CURRENT_DAY } from './calendar';
import { formatDate } from './format';

export function DayInput({
  edge,
  label,
  day,
  min,
  max,
  onChange,
}: {
  /** Which end of a date range this is. A chosen month sets its first or its last day. */
  edge: 'from' | 'to';
  label: string;
  day: number;
  min: number;
  max: number;
  onChange: (day: number) => void;
}) {
  const id = useId();
  const [isOpen, setIsOpen] = useState(false);
  return (
    <div className="flex flex-col gap-1.5">
      <span id={id} className="text-xs text-muted-foreground">
        {label}
      </span>
      <Popover open={isOpen} onOpenChange={setIsOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            aria-label={`${label}: ${formatDate(day)}`}
            className="w-full justify-between px-2.5 font-normal tabular-nums"
          >
            {formatDate(day)}
            <CalendarDays className="text-muted-foreground" />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          aria-labelledby={id}
          className="max-h-(--radix-popover-content-available-height) w-auto overflow-y-auto"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            const content = event.currentTarget as HTMLElement;
            content.querySelector<HTMLElement>(`[${CURRENT_DAY}]`)?.focus();
          }}
          // React passes the event on to the panel around the field, which Escape would close too.
          onKeyDown={(event) => event.stopPropagation()}
        >
          <Calendar
            value={day}
            min={min}
            max={max}
            onChoose={(next) => {
              setIsOpen(false);
              if (next !== day) onChange(next);
            }}
            onChooseMonth={(first) => {
              const next = edge === 'from' ? first : addMonths(first, 1) - 1;
              onChange(Math.min(max, Math.max(min, next)));
            }}
          />
        </PopoverContent>
      </Popover>
    </div>
  );
}

import { CalendarDays } from 'lucide-react';
import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar, CURRENT_DAY } from './calendar';
import { formatDate } from './format';

export function DayInput({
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
          collisionPadding={8}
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
          />
        </PopoverContent>
      </Popover>
    </div>
  );
}

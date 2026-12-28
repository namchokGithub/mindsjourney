import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { type KeyboardEvent, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { copy } from '@/copy';
import { addMonths, DAY_MS, firstOfMonth, weekdayOf, weeksOfMonth } from '@/domain/time';
import { cn } from '@/lib/utils';
import { formatDate, formatMonth, formatShortMonth, formatWeekday } from './format';

/** Marks the day that takes the focus when the calendar opens. */
export const CURRENT_DAY = 'data-current-day';

const CELL =
  'cursor-pointer rounded-md tabular-nums outline-none hover:bg-white/8 focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-30';
const CHOSEN = 'bg-primary font-medium text-primary-foreground hover:bg-primary';

const dayOfMonth = (day: number) => day - firstOfMonth(day) + 1;
const dateOf = (day: number) => new Date(day * DAY_MS);

function dayAfterKey(key: string, day: number): number | null {
  switch (key) {
    case 'ArrowLeft':
      return day - 1;
    case 'ArrowRight':
      return day + 1;
    case 'ArrowUp':
      return day - 7;
    case 'ArrowDown':
      return day + 7;
    case 'PageUp':
      return addMonths(day, -1);
    case 'PageDown':
      return addMonths(day, 1);
    case 'Home':
      return day - weekdayOf(day);
    case 'End':
      return day - weekdayOf(day) + 6;
    default:
      return null;
  }
}

export function Calendar({
  value,
  min,
  max,
  onChoose,
  onChooseMonth,
}: {
  value: number;
  min: number;
  max: number;
  onChoose: (day: number) => void;
  /** Gets the first day of the month. The calendar stays open for a choice of the day. */
  onChooseMonth: (first: number) => void;
}) {
  const [current, setCurrent] = useState(value);
  const [isChoosingMonth, setIsChoosingMonth] = useState(false);
  const currentButton = useRef<HTMLButtonElement>(null);
  const takesFocus = useRef(false);
  useEffect(() => {
    if (takesFocus.current) currentButton.current?.focus();
    takesFocus.current = false;
  }, [current, isChoosingMonth]);

  const clamp = (day: number) => Math.min(max, Math.max(min, day));
  const moveTo = (day: number) => setCurrent(clamp(day));
  const step = isChoosingMonth ? 12 : 1;
  const unit = isChoosingMonth ? 'year' : 'month';
  const january = addMonths(firstOfMonth(current), -dateOf(current).getUTCMonth());
  const shownFrom = isChoosingMonth ? january : firstOfMonth(current);
  const weeks = weeksOfMonth(current);

  const handleKeyDown = (event: KeyboardEvent) => {
    const next = dayAfterKey(event.key, current);
    if (next === null) return;
    event.preventDefault();
    takesFocus.current = clamp(next) !== current;
    moveTo(next);
  };

  return (
    <div className="flex flex-col gap-2 text-sm">
      <div className="flex items-center justify-between gap-1">
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={copy.range.previous[unit]}
          disabled={shownFrom <= min}
          onClick={() => moveTo(addMonths(current, -step))}
        >
          <ChevronLeft />
        </Button>
        <Button
          size="sm"
          variant="ghost"
          aria-expanded={isChoosingMonth}
          onClick={() => setIsChoosingMonth(!isChoosingMonth)}
        >
          <span className="sr-only">{copy.range.chooseMonth}: </span>
          <span aria-live="polite" className="tabular-nums">
            {isChoosingMonth ? dateOf(january).getUTCFullYear() : formatMonth(current)}
          </span>
          <ChevronDown className={cn(isChoosingMonth && 'rotate-180')} />
        </Button>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={copy.range.next[unit]}
          disabled={addMonths(shownFrom, step) > max}
          onClick={() => moveTo(addMonths(current, step))}
        >
          <ChevronRight />
        </Button>
      </div>
      {isChoosingMonth ? (
        <div className="grid w-56 grid-cols-3 gap-1 pointer-coarse:w-77 max-[350px]:pointer-coarse:w-70">
          {Array.from({ length: 12 }, (_, i) => addMonths(january, i)).map((first, i) => (
            <button
              key={first}
              type="button"
              aria-label={formatMonth(first)}
              aria-pressed={first === firstOfMonth(value)}
              disabled={first > max || addMonths(first, 1) <= min}
              onClick={() => {
                takesFocus.current = true;
                moveTo(addMonths(current, i - dateOf(current).getUTCMonth()));
                setIsChoosingMonth(false);
                onChooseMonth(first);
              }}
              className={cn(CELL, 'h-11', first === firstOfMonth(value) && CHOSEN)}
            >
              {formatShortMonth(first)}
            </button>
          ))}
        </div>
      ) : (
        <table role="grid" aria-label={formatMonth(current)} onKeyDown={handleKeyDown}>
          <thead>
            <tr>
              {Array.from({ length: 7 }, (_, i) => current - weekdayOf(current) + i).map((day) => (
                <th
                  key={weekdayOf(day)}
                  scope="col"
                  className="h-7 text-xs font-normal text-muted-foreground"
                >
                  {formatWeekday(day)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {weeks.map((week, row) => (
              <tr key={row}>
                {week.map((day, column) => (
                  <td key={column} aria-selected={day === value} className="p-0">
                    {day !== null && (
                      <button
                        ref={day === current ? currentButton : undefined}
                        type="button"
                        tabIndex={day === current ? 0 : -1}
                        aria-label={formatDate(day)}
                        disabled={day < min || day > max}
                        onClick={() => onChoose(day)}
                        className={cn(
                          CELL,
                          'size-8 pointer-coarse:size-11 max-[350px]:pointer-coarse:size-10',
                          day === value && CHOSEN,
                        )}
                        {...(day === current && { [CURRENT_DAY]: '' })}
                      >
                        {dayOfMonth(day)}
                      </button>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

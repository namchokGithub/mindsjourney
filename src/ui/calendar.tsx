import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { type KeyboardEvent, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { copy } from '@/copy';
import {
  addMonths,
  firstOfMonth,
  firstOfYear,
  weekdayOf,
  weeksOfMonth,
  yearOf,
  yearsIn,
} from '@/domain/time';
import { cn } from '@/lib/utils';
import { formatDate, formatMonth, formatShortMonth, formatWeekday } from './format';

/** Marks the day that takes the focus when the calendar opens. */
export const CURRENT_DAY = 'data-current-day';

const CELL =
  'cursor-pointer rounded-md tabular-nums outline-none hover:bg-white/8 focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-30';
/** The months of a year, or the years. As wide as the days. */
const LIST = 'grid w-56 grid-cols-3 gap-1 pointer-coarse:w-77 max-[350px]:pointer-coarse:w-70';
const LIST_CELL = `${CELL} h-11 focus-visible:ring-inset`;
const CHOSEN = 'bg-primary font-medium text-primary-foreground hover:bg-primary';

const dayOfMonth = (day: number) => day - firstOfMonth(day) + 1;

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
  edge,
  onChoose,
  onJump,
}: {
  value: number;
  min: number;
  max: number;
  /** Which end of a date range this is. A month or a year stands for its first or its last day. */
  edge: 'from' | 'to';
  onChoose: (day: number) => void;
  /** Gets the day of a chosen month or year. The calendar stays open for a choice of the day. */
  onJump: (day: number) => void;
}) {
  const [current, setCurrent] = useState(value);
  const [shown, setShown] = useState<'days' | 'months' | 'years'>('days');
  /** The button of the current day, month, or year. */
  const currentButton = useRef<HTMLButtonElement>(null);
  const takesFocus = useRef(false);
  useEffect(() => {
    if (shown === 'years') currentButton.current?.scrollIntoView({ block: 'center' });
    if (takesFocus.current) currentButton.current?.focus();
    takesFocus.current = false;
  }, [current, shown]);

  const clamp = (day: number) => Math.min(max, Math.max(min, day));
  const moveTo = (day: number) => setCurrent(clamp(day));
  const [step, unit] = shown === 'months' ? ([12, 'year'] as const) : ([1, 'month'] as const);
  const year = yearOf(current);
  const january = firstOfYear(year);
  const shownFrom = shown === 'months' ? january : firstOfMonth(current);
  const weeks = weeksOfMonth(current);

  const jump = (first: number, last: number, next: 'days' | 'months') => {
    const day = clamp(edge === 'from' ? first : last);
    takesFocus.current = true;
    setCurrent(day);
    setShown(next);
    onJump(day);
  };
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
          className={cn(shown === 'years' && 'invisible')}
        >
          <ChevronLeft />
        </Button>
        <div className="flex">
          {(['months', 'years'] as const).map((list) => (
            <Button
              key={list}
              size="sm"
              variant="ghost"
              aria-expanded={shown === list}
              onClick={() => setShown(shown === list ? 'days' : list)}
              className="gap-0.5 px-2 tabular-nums"
            >
              <span className="sr-only">{copy.range.choose[list]}: </span>
              <span aria-live="polite">{list === 'months' ? formatShortMonth(current) : year}</span>
              <ChevronDown className={cn(shown === list && 'rotate-180')} />
            </Button>
          ))}
        </div>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={copy.range.next[unit]}
          disabled={addMonths(shownFrom, step) > max}
          onClick={() => moveTo(addMonths(current, step))}
          className={cn(shown === 'years' && 'invisible')}
        >
          <ChevronRight />
        </Button>
      </div>
      {shown === 'years' && (
        // Half of the fifth row looks out, so that a long list shows that it goes on.
        <div
          className={cn(
            LIST,
            'fade-more max-h-54 overflow-y-auto overscroll-contain [scrollbar-width:thin]',
          )}
        >
          {yearsIn({ fromDay: min, toDay: max }).map(({ year: each, range }) => (
            <button
              key={each}
              ref={each === year ? currentButton : undefined}
              type="button"
              aria-pressed={each === yearOf(value)}
              onClick={() => jump(range.fromDay, range.toDay, 'months')}
              className={cn(LIST_CELL, each === yearOf(value) && CHOSEN)}
            >
              {each}
            </button>
          ))}
        </div>
      )}
      {shown === 'months' && (
        <div className={LIST}>
          {Array.from({ length: 12 }, (_, i) => addMonths(january, i)).map((first) => (
            <button
              key={first}
              ref={first === firstOfMonth(current) ? currentButton : undefined}
              type="button"
              aria-label={formatMonth(first)}
              aria-pressed={first === firstOfMonth(value)}
              disabled={first > max || addMonths(first, 1) <= min}
              onClick={() => jump(first, addMonths(first, 1) - 1, 'days')}
              className={cn(LIST_CELL, first === firstOfMonth(value) && CHOSEN)}
            >
              {formatShortMonth(first)}
            </button>
          ))}
        </div>
      )}
      {shown === 'days' && (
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

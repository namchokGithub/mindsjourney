import type { ReactNode } from 'react';
import { copy } from '@/copy';
import type { DayRange } from '@/domain/types';
import { COMPARE_COLORS } from '@/globe/palette';
import { cn } from '@/lib/utils';
import { type CompareWith, isYear, rangeFor } from '@/view/compare-ranges';
import { DayInput } from './day-input';
import { formatCount, formatRange } from './format';
import { Picker, SEGMENT, SEGMENTS } from './picker';
import { RangePicker } from './range-picker';

const PREVIOUS = 'previous';
const CUSTOM = 'custom';

function Side({ index, children }: { index: number; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col items-start gap-1.5">
      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <span
          aria-hidden
          className="size-2.5 rounded-full"
          style={{ background: COMPARE_COLORS[index] }}
        />
        {copy.compare.sides[index]}
      </p>
      {children}
    </div>
  );
}

/** The selected dates of the globe, and the ones to compare them with. */
export function ComparePeriods({
  range,
  extent,
  years,
  compareWith,
  onChoose,
}: {
  range: DayRange;
  extent: DayRange;
  /** The other years with records on the same dates. */
  years: number[];
  compareWith: CompareWith;
  onChoose: (compareWith: CompareWith) => void;
}) {
  const other = rangeFor(compareWith, range);
  let current = CUSTOM;
  if (compareWith === PREVIOUS) current = PREVIOUS;
  else if (isYear(compareWith)) current = String(compareWith.year);
  const labels: Record<string, string> = {
    [PREVIOUS]: copy.compare.previous(formatCount(range.toDay - range.fromDay + 1)),
    [CUSTOM]: copy.compare.custom,
  };
  const choose = (name: string) => {
    if (name === PREVIOUS) onChoose(PREVIOUS);
    else if (name === CUSTOM) onChoose(other);
    else onChoose({ year: Number(name) });
  };
  return (
    <div className="grid gap-x-6 gap-y-3 roomy:grid-cols-[auto_1fr]">
      <Side index={0}>
        <RangePicker
          range={range}
          extent={extent}
          className="h-9 border-input bg-input/30 px-3 text-sm pointer-coarse:h-11"
        />
      </Side>
      <Side index={1}>
        <Picker
          title={copy.compare.sides[1]}
          names={[...years.map(String), PREVIOUS, CUSTOM]}
          current={current}
          onChoose={choose}
          labelOf={(name) => labels[name] ?? copy.compare.sameDates(Number(name))}
          className={cn(SEGMENTS, 'flex flex-wrap')}
          itemClassName={cn(
            SEGMENT,
            'min-h-8 px-3 whitespace-nowrap tabular-nums data-[state=on]:bg-primary data-[state=on]:text-primary-foreground pointer-coarse:min-h-11',
          )}
        >
          {(name) => labels[name] ?? name}
        </Picker>
        {current === CUSTOM ? (
          <div className="grid w-full max-w-80 grid-cols-2 gap-3">
            <DayInput
              edge="from"
              label={copy.range.from}
              day={other.fromDay}
              min={Math.min(extent.fromDay, other.fromDay)}
              max={other.toDay}
              onChange={(fromDay) => onChoose({ ...other, fromDay })}
            />
            <DayInput
              edge="to"
              label={copy.range.to}
              day={other.toDay}
              min={other.fromDay}
              max={Math.max(extent.toDay, other.toDay)}
              onChange={(toDay) => onChoose({ ...other, toDay })}
            />
          </div>
        ) : (
          <p className="text-xs text-muted-foreground tabular-nums">{formatRange(other)}</p>
        )}
      </Side>
    </div>
  );
}

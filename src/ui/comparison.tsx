import type { LucideIcon } from 'lucide-react';
import { useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { copy } from '@/copy';
import type { DayRange } from '@/domain/types';
import { MODE_COLORS } from '@/globe/palette';
import { cn } from '@/lib/utils';
import type { Statistics } from '@/statistics/compute-statistics';
import { type CompareWith, rangeFor } from '@/view/compare-ranges';
import { compareRange, requestTotals, useViewStore } from '@/view/store';
import type { JourneyView } from '@/view/types';
import { DayInput } from './day-input';
import { formatChange, formatCount, formatKm, formatPercentChange, formatRange } from './format';
import { MODE_ICONS } from './mode-icons';

const PRESETS = ['previous', 'last-year'] as const;
const SERIES = ['bg-foreground', 'bg-ring/60'];

type Row = {
  label: string;
  /** The selected range, then the other one. */
  values: [number, number];
  format: (value: number) => string;
  change: string | null;
  icon?: { Icon: LucideIcon; color: string };
};

const distanceRow = (label: string, now: number, before: number, icon?: Row['icon']): Row => ({
  label,
  values: [now, before],
  format: formatKm,
  change: formatPercentChange(now, before),
  icon,
});

const countRow = (label: string, now: number, before: number): Row => ({
  label,
  values: [now, before],
  format: formatCount,
  change: formatChange(now, before),
});

const perDay = ({ meters, daysWithData }: Statistics) => meters / Math.max(1, daysWithData);

function totalRows(now: Statistics, before: Statistics): Row[] {
  return [
    distanceRow(copy.compare.distance, now.meters, before.meters),
    distanceRow(copy.compare.perDay, perDay(now), perDay(before)),
    countRow(copy.stats.days, now.daysWithData, before.daysWithData),
    countRow(copy.stats.visits, now.visits, before.visits),
    countRow(copy.stats.places, now.places, before.places),
    countRow(copy.stats.countries, now.countryCodes.length, before.countryCodes.length),
  ];
}

function modeRows(now: Statistics, before: Statistics): Row[] {
  const metersOf = ({ modes }: Statistics) =>
    new Map(modes.map((mode) => [mode.mode, mode.meters]));
  const [current, other] = [metersOf(now), metersOf(before)];
  return [...new Set([...current.keys(), ...other.keys()])]
    .map((mode) =>
      distanceRow(copy.modes[mode], current.get(mode) ?? 0, other.get(mode) ?? 0, {
        Icon: MODE_ICONS[mode],
        color: MODE_COLORS[mode],
      }),
    )
    .sort((a, b) => Math.max(...b.values) - Math.max(...a.values));
}

function Rows({ rows, ranges }: { rows: Row[]; ranges: string[] }) {
  return (
    <ul className="flex flex-col gap-3">
      {rows.map(({ label, values, format, change, icon }) => (
        <li key={label}>
          <p className="flex items-center gap-2">
            {icon && <icon.Icon aria-hidden className="size-4" style={{ color: icon.color }} />}
            <span className="flex-1">{label}</span>
            <span className="text-xs text-muted-foreground tabular-nums">
              {change ?? (values[0] > 0 && copy.compare.only)}
            </span>
          </p>
          {values.map((value, i) => (
            <p key={i} className="mt-1 grid grid-cols-[1fr_5.5rem] items-center gap-2 text-xs">
              <span aria-hidden className="h-1.5 overflow-hidden rounded-full bg-white/8">
                <span
                  className={cn('block h-full rounded-full', SERIES[i])}
                  style={{ width: `${(value / Math.max(...values, 1)) * 100}%` }}
                />
              </span>
              <span className={cn('text-right tabular-nums', i > 0 && 'text-muted-foreground')}>
                <span className="sr-only">{ranges[i]}: </span>
                {format(value)}
              </span>
            </p>
          ))}
        </li>
      ))}
    </ul>
  );
}

/** The totals of the selected date range next to those of another one. */
export function Comparison({
  view,
  extent,
  compareWith,
}: {
  view: JourneyView;
  extent: DayRange;
  compareWith: CompareWith;
}) {
  const compared = useViewStore((state) => state.compared);
  const { fromDay, toDay } = rangeFor(compareWith, view.range);
  // A new view can come from an import, which changes the totals of every date range.
  useEffect(() => requestTotals({ fromDay, toDay }), [view, fromDay, toDay]);

  const isCurrent = compared?.range.fromDay === fromDay && compared.range.toDay === toDay;
  const ranges = [view.range, { fromDay, toDay }].map(formatRange);
  return (
    <div className="flex flex-col gap-4 text-sm">
      <div className="flex flex-wrap gap-1.5">
        {PRESETS.map((preset) => (
          <Button
            key={preset}
            size="sm"
            variant={preset === compareWith ? 'default' : 'secondary'}
            aria-pressed={preset === compareWith}
            onClick={() => compareRange(preset)}
          >
            {copy.compare.presets[preset]}
          </Button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-1">
        <DayInput
          label={copy.range.from}
          day={fromDay}
          min={Math.min(extent.fromDay, fromDay)}
          max={toDay}
          onChange={(fromDay) => compareRange({ fromDay, toDay })}
        />
        <DayInput
          label={copy.range.to}
          day={toDay}
          min={fromDay}
          max={extent.toDay}
          onChange={(toDay) => compareRange({ fromDay, toDay })}
        />
      </div>
      <ul className="flex flex-col gap-1 text-xs">
        {ranges.map((range, i) => (
          <li key={i} className="flex items-center gap-2 tabular-nums">
            <span aria-hidden className={cn('h-1.5 w-6 rounded-full', SERIES[i])} />
            {range}
          </li>
        ))}
      </ul>
      {compared && isCurrent && (
        <>
          {compared.totals.daysWithData === 0 && (
            <p role="status" className="text-xs text-muted-foreground">
              {copy.compare.empty}
            </p>
          )}
          <Rows rows={totalRows(view.statistics, compared.totals)} ranges={ranges} />
          <section>
            <h3 className="mb-2 font-medium">{copy.stats.transport}</h3>
            <Rows rows={modeRows(view.statistics, compared.totals)} ranges={ranges} />
          </section>
          <p className="text-xs leading-relaxed text-muted-foreground">{copy.compare.changeHint}</p>
        </>
      )}
    </div>
  );
}

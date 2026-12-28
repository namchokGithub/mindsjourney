import { ArrowDown, ArrowUp } from 'lucide-react';
import { copy } from '@/copy';
import type { TransportMode } from '@/domain/types';
import { COMPARE_COLORS } from '@/globe/palette';
import type { Statistics } from '@/statistics/compute-statistics';
import { formatCount, formatKm, formatPercentChange } from './format';
import { ModeIcon } from './mode-icon';

/** The totals of the selected dates and of the other ones. */
export type TotalsPair = { now: Statistics; before: Statistics };

/** More is not better here, so the color stays the same in both directions. */
function Change({ now, before }: { now: number; before: number }) {
  const change = formatPercentChange(now, before);
  if (!change) return null;
  const Icon = now > before ? ArrowUp : ArrowDown;
  return (
    <span className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-white/8 px-1.5 py-0.5 text-xs font-medium text-foreground tabular-nums">
      {change !== copy.compare.same && <Icon aria-hidden className="size-3" />}
      {change}
    </span>
  );
}

const perDay = ({ meters, daysWithData }: Statistics) => meters / Math.max(1, daysWithData);

const CARDS: { label: string; valueOf: (totals: Statistics) => number; isDistance?: boolean }[] = [
  { label: copy.compare.distance, valueOf: ({ meters }) => meters, isDistance: true },
  { label: copy.compare.perDay, valueOf: perDay, isDistance: true },
  { label: copy.stats.days, valueOf: ({ daysWithData }) => daysWithData },
  { label: copy.stats.visits, valueOf: ({ visits }) => visits },
  { label: copy.stats.places, valueOf: ({ places }) => places },
  { label: copy.stats.countries, valueOf: ({ countryCodes }) => countryCodes.length },
];

export function StatCards({ now, before }: TotalsPair) {
  return (
    <dl className="grid auto-rows-fr grid-cols-2 gap-2">
      {CARDS.map(({ label, valueOf, isDistance }) => {
        const [current, other] = [valueOf(now), valueOf(before)];
        const format = isDistance ? formatKm : formatCount;
        return (
          <div key={label} className="flex flex-col rounded-lg bg-white/4 p-3">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="mt-1 text-xl leading-tight font-semibold tabular-nums">
              {format(current)}
            </dd>
            <dd className="mt-auto flex flex-wrap items-center justify-between gap-x-2 gap-y-1 pt-1 text-xs text-muted-foreground tabular-nums">
              {copy.compare.versus(format(other))}
              <Change now={current} before={other} />
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

/** The distance of each transport type. All bars have the same scale. */
export function TransportBars({ now, before }: TotalsPair) {
  const totals = [now, before].map(
    ({ modes }) => new Map<TransportMode, number>(modes.map(({ mode, meters }) => [mode, meters])),
  );
  const rows = [...new Set(totals.flatMap((modes) => [...modes.keys()]))]
    .map((mode) => ({ mode, values: totals.map((modes) => modes.get(mode) ?? 0) }))
    .sort((a, b) => Math.max(...b.values) - Math.max(...a.values));
  const longest = Math.max(1, ...rows.flatMap(({ values }) => values));
  return (
    <ul className="flex flex-col gap-3">
      {rows.map(({ mode, values }) => (
        <li
          key={mode}
          className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 sm:grid-cols-[9rem_1fr_4rem]"
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <ModeIcon mode={mode} className="size-4" />
            <span className="truncate">{copy.modes[mode]}</span>
          </span>
          <span className="flex justify-end sm:order-last">
            <Change now={values[0]} before={values[1]} />
          </span>
          <span className="flex flex-col gap-0.5 max-sm:col-span-2">
            {values.map((value, i) => (
              <span key={i} className="flex items-center gap-2 text-xs leading-4 tabular-nums">
                {/* The number stands right behind its bar and always has room. */}
                <span
                  aria-hidden
                  className="h-2 shrink-0 rounded-r-sm"
                  style={{
                    width: `calc((100% - 5rem) * ${value / longest})`,
                    minWidth: value > 0 ? 2 : 0,
                    background: COMPARE_COLORS[i],
                  }}
                />
                <span className={i > 0 ? 'text-muted-foreground' : undefined}>
                  <span className="sr-only">{copy.compare.sides[i]}: </span>
                  {formatKm(value)}
                </span>
              </span>
            ))}
          </span>
        </li>
      ))}
    </ul>
  );
}

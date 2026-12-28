import { type KeyboardEvent, type PointerEvent, useCallback, useState } from 'react';
import { copy } from '@/copy';
import { COMPARE_COLORS } from '@/globe/palette';
import { cn } from '@/lib/utils';
import {
  type ComparePoint,
  type CompareMetric,
  type CompareSeries,
  niceTicks,
} from '@/view/compare-series';
import { formatCount, formatKm, formatRange, formatShortDate } from './format';

const MARGIN = { top: 10, right: 12, bottom: 24 };
const TICK_PIXELS = { x: 88, y: 72 };
const CHARACTER_PIXELS = 6.4;

/** The first line lies on top, because it stands for the selected dates. */
const DRAWN = [1, 0];

function useSize() {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const ref = useCallback((element: HTMLDivElement | null) => {
    if (!element) return;
    const observer = new ResizeObserver(() =>
      setSize({ width: element.clientWidth, height: element.clientHeight }),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, size] as const;
}

/** Two periods as lines from their first day on. Pointing at a step shows its values above. */
export function CompareChart({
  series: { step, lines },
  metric,
  isRunning,
  isSameDates,
  className,
}: {
  series: CompareSeries;
  metric: CompareMetric;
  isRunning: boolean;
  /** The periods are the same dates of two years, so one date names a step of both. */
  isSameDates: boolean;
  className?: string;
}) {
  const [ref, { width, height }] = useSize();
  const [pointed, setPointed] = useState<number | null>(null);
  const count = Math.max(...lines.map((line) => line.length));
  // The dates can change while a step is pointed at.
  const shown = pointed === null ? null : Math.min(pointed, count - 1);
  const format = metric === 'meters' ? formatKm : formatCount;

  const values = lines.flatMap((line) => line.map(({ value }) => value ?? 0));
  const innerHeight = Math.max(1, height - MARGIN.top - MARGIN.bottom);
  const ticks = niceTicks(Math.max(...values), Math.max(2, innerHeight / TICK_PIXELS.y));
  const longestTick = Math.max(...ticks.map((tick) => format(tick).length));
  const left = Math.ceil(longestTick * CHARACTER_PIXELS) + 8;
  const innerWidth = Math.max(1, width - left - MARGIN.right);
  const xOf = (i: number) => left + (count > 1 ? i / (count - 1) : 0.5) * innerWidth;
  const yOf = (value: number) => MARGIN.top + (1 - value / ticks[ticks.length - 1]) * innerHeight;
  const pathOf = (line: ComparePoint[]) =>
    line
      .flatMap(({ value }, i) => (value === null ? [] : [`${xOf(i)} ${yOf(value)}`]))
      .map((at, i) => (i === 0 ? 'M' : 'L') + at)
      .join('');

  const every = Math.max(1, Math.ceil(count / Math.max(2, innerWidth / TICK_PIXELS.x)));
  const nameOf = (i: number) => {
    if (isSameDates) return formatShortDate(lines[0][Math.min(i, lines[0].length - 1)].fromDay);
    if (step === 'month') return copy.compare.month(i + 1);
    return copy.compare.day(i * (step === 'week' ? 7 : 1) + 1);
  };

  /** What the numbers above the chart stand for: a step, or the whole period. */
  const readings = lines.map((line) => {
    const known = line.filter(({ value }) => value !== null);
    const point = shown === null ? undefined : line[shown];
    if (shown !== null && !isRunning) return { days: point, value: point?.value ?? null };
    const [first, last] = [line[0], point ?? line[line.length - 1]];
    const total = isRunning
      ? (known.at(-1)?.value ?? null)
      : known.reduce((sum, { value }) => sum + value!, 0);
    return {
      days: shown !== null && !point ? undefined : { fromDay: first.fromDay, toDay: last.toDay },
      value: shown === null ? total : (point?.value ?? null),
    };
  });
  const texts = readings.map(({ days, value }) => ({
    days: days ? formatRange(days) : copy.compare.over,
    value: value === null ? copy.compare.noValue : format(value),
  }));

  const point = (event: PointerEvent<HTMLElement>) => {
    const x = event.clientX - event.currentTarget.getBoundingClientRect().left - left;
    const i = Math.round((x / innerWidth) * (count - 1));
    setPointed(Math.min(count - 1, Math.max(0, i)));
  };
  const handleKeyDown = (event: KeyboardEvent) => {
    const at = shown ?? 0;
    const next = {
      ArrowRight: shown === null ? 0 : at + 1,
      ArrowLeft: at - 1,
      Home: 0,
      End: count - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setPointed(Math.min(count - 1, Math.max(0, next)));
  };

  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <ul className="grid grid-cols-2 gap-3">
        {texts.map(({ days, value }, i) => (
          <li key={i} className="flex min-w-0 gap-2">
            <span
              aria-hidden
              className={cn('mt-2.5 h-0 w-4 shrink-0 border-t-2', i > 0 && 'border-dashed')}
              style={{ borderColor: COMPARE_COLORS[i] }}
            />
            <div className="min-w-0">
              <p className="text-base font-semibold tabular-nums">{value}</p>
              <p className="text-xs text-muted-foreground tabular-nums">{days}</p>
            </div>
          </li>
        ))}
      </ul>
      <div
        ref={ref}
        role="slider"
        tabIndex={0}
        aria-label={copy.compare.chartLabel(copy.compare.metrics[metric])}
        aria-valuemin={1}
        aria-valuemax={count}
        aria-valuenow={(shown ?? count - 1) + 1}
        aria-valuetext={texts.map(({ days, value }) => `${days}: ${value}`).join('. ')}
        onKeyDown={handleKeyDown}
        onPointerDown={point}
        onPointerMove={point}
        onPointerLeave={(event) => event.pointerType === 'mouse' && setPointed(null)}
        onBlur={() => setPointed(null)}
        className="relative min-h-0 flex-1 touch-pan-y rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {width > 0 && (
          <svg
            aria-hidden
            width={width}
            height={height}
            className="absolute inset-0 fill-muted-foreground text-[0.6875rem] tabular-nums"
          >
            {ticks.map((tick) => (
              <g key={tick}>
                <line
                  x1={left}
                  x2={width - MARGIN.right}
                  y1={yOf(tick)}
                  y2={yOf(tick)}
                  className="stroke-foreground/10"
                />
                <text x={left - 8} y={yOf(tick)} dy="0.32em" textAnchor="end">
                  {format(tick)}
                </text>
              </g>
            ))}
            {Array.from({ length: Math.ceil(count / every) }, (_, i) => i * every)
              // A name at the right end would stick out.
              .filter((i) => i === 0 || xOf(i) < width - 28)
              .map((i) => (
                <text
                  key={i}
                  x={xOf(i)}
                  y={height - 6}
                  textAnchor={i === 0 && count > 1 ? 'start' : 'middle'}
                >
                  {nameOf(i)}
                </text>
              ))}
            {shown !== null && (
              <line
                x1={xOf(shown)}
                x2={xOf(shown)}
                y1={MARGIN.top}
                y2={MARGIN.top + innerHeight}
                className="stroke-foreground/40"
              />
            )}
            {DRAWN.map((i) => (
              <path
                key={i}
                d={pathOf(lines[i])}
                fill="none"
                stroke={COMPARE_COLORS[i]}
                strokeWidth={2}
                strokeDasharray={i > 0 ? '5 5' : undefined}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            ))}
            {DRAWN.map((i) => {
              const last = lines[i].findLastIndex(({ value }) => value !== null);
              const at = shown ?? last;
              const value = lines[i][at]?.value;
              return (
                value != null && (
                  <circle
                    key={i}
                    cx={xOf(at)}
                    cy={yOf(value)}
                    r={4.5}
                    fill={COMPARE_COLORS[i]}
                    className="stroke-card"
                    strokeWidth={2}
                  />
                )
              );
            })}
          </svg>
        )}
      </div>
    </div>
  );
}

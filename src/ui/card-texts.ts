import { copy } from '@/copy';
import { DAY_MS, MINUTE_MS } from '@/domain/time';
import type { CardTexts } from '@/share/card';
import type { CardFacts, FigureValue } from '@/share/facts';
import { formatClock, formatCount, formatDate, formatHours, formatKm, formatRange } from './format';

function describeFigure({ name, value }: FigureValue): CardTexts['figures'][number] {
  if (name === 'distance') return { value: formatKm(value), label: copy.share.figure.distance() };
  if (name === 'time')
    return { value: formatHours(value * MINUTE_MS), label: copy.share.figure.time() };
  return { value: formatCount(value), label: copy.share.figure[name](value) };
}

export function describeCard({ days, clock, figures }: CardFacts): CardTexts {
  const clockAt = (minutes: number) => formatClock(days.fromDay * DAY_MS + minutes * MINUTE_MS, 0);
  return {
    title: formatRange(days),
    start: clock
      ? `${formatDate(days.fromDay)}, ${clockAt(clock.start)}`
      : formatDate(days.fromDay),
    end: clock ? clockAt(clock.end) : formatDate(days.toDay),
    modes: copy.modes,
    figures: figures.map(describeFigure),
  };
}

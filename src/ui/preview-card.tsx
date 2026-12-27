import {
  BriefcaseBusiness,
  CalendarDays,
  ChevronRight,
  House,
  type LucideIcon,
  MapPin,
} from 'lucide-react';
import { type CSSProperties, type ReactNode, useEffect } from 'react';
import { copy } from '@/copy';
import { MINUTE_MS } from '@/domain/time';
import type { PlaceKind } from '@/domain/types';
import { MODE_ICONS } from '@/globe/mode-icons';
import { requestModelPictures, useModelPictures } from '@/globe/model-pictures';
import { MODE_COLORS, PLACE_COLORS } from '@/globe/palette';
import { cn } from '@/lib/utils';
import { toTimelineTime } from '@/timeline/build-schedule';
import type { JourneyView, NameablePlace } from '@/view/types';
import { formatDayAndClock, formatHours, formatKm, formatMoments } from './format';
import { useEndNames } from './use-end-names';

const PLACE_ICONS: Record<PlaceKind, LucideIcon> = {
  home: House,
  work: BriefcaseBusiness,
  other: MapPin,
};

const lengthOf = ({ start, end }: { start: number; end: number }) =>
  formatHours(Math.max(MINUTE_MS, end - start));

/** The date, a picture in the accent color, and the most important fact in large text beside it. */
function Layout({
  accent,
  date,
  picture,
  label,
  children,
}: {
  accent: string;
  date: string;
  picture: ReactNode;
  label: string;
  children: ReactNode;
}) {
  return (
    <div style={{ '--mode': accent } as CSSProperties}>
      <p className="flex items-center gap-2 text-xs text-muted-foreground tabular-nums">
        <CalendarDays aria-hidden className="size-3.5 shrink-0" />
        {date}
      </p>
      <div className="mt-2.5 flex items-center gap-3">
        <span className="grid size-14 shrink-0 place-items-center rounded-xl bg-[radial-gradient(circle_at_50%_35%,color-mix(in_srgb,var(--mode)_38%,var(--card)),color-mix(in_srgb,var(--mode)_10%,var(--card)))] text-(--mode) ring-1 ring-(--mode)/25 ring-inset">
          {picture}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-(--mode)">{label}</p>
          {children}
        </div>
      </div>
    </div>
  );
}

function End({ name, kind, className }: { name: string; kind: PlaceKind; className?: string }) {
  const Icon = PLACE_ICONS[kind];
  return (
    <span className={cn('flex min-w-0 items-center gap-1.5', className)}>
      <Icon aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
      <span className="line-clamp-3 font-medium">{name}</span>
    </span>
  );
}

/** Says when and where the pointed part of the journey took place. */
export function PreviewCard({
  view,
  index,
  seconds,
  nameOf,
}: {
  view: JourneyView;
  index: number;
  seconds: number;
  nameOf: (place: NameablePlace) => string;
}) {
  const item = view.items[index];
  const names = useEndNames(view.places, item.kind === 'leg' ? item : null, nameOf);
  const pictures = useModelPictures();
  useEffect(requestModelPictures, []);
  const placeOf = (key: string | null) => view.places.find(({ placeKey }) => placeKey === key);

  if (item.kind === 'visit') {
    const place = placeOf(item.placeKey);
    const kind = place?.kind ?? 'other';
    const Icon = PLACE_ICONS[kind];
    return (
      <Layout
        accent={PLACE_COLORS[kind]}
        date={formatMoments(item.start, item.end, item.utcOffsetMinutes)}
        picture={<Icon className="size-6" />}
        label={copy.player.visit}
      >
        {place && (
          <p className="line-clamp-2 text-base leading-tight font-semibold">{nameOf(place)}</p>
        )}
        <p className="text-xs text-muted-foreground tabular-nums">{lengthOf(item)}</p>
      </Layout>
    );
  }

  const Icon = MODE_ICONS[item.mode];
  const picture = pictures[item.mode];
  const kindOf = (key: string | null) => placeOf(key)?.kind ?? 'other';
  return (
    <>
      <Layout
        accent={MODE_COLORS[item.mode]}
        date={formatDayAndClock(toTimelineTime(view.schedule, seconds), item.utcOffsetMinutes)}
        picture={
          picture ? <img src={picture} alt="" className="size-12" /> : <Icon className="size-6" />
        }
        label={copy.modes[item.mode]}
      >
        <p className="flex items-baseline gap-1.5 tabular-nums">
          <span className="text-xl leading-tight font-semibold tracking-tight">
            {formatKm(item.distanceMeters)}
          </span>
          <span className="text-xs text-muted-foreground">· {lengthOf(item)}</span>
        </p>
      </Layout>
      {/* The names can come later, and the card must not jump then. */}
      <div className="mt-3 flex min-h-8 items-center border-t border-border pt-2.5 text-[0.8125rem] leading-tight">
        {names &&
          (names.from === names.to ? (
            <End name={names.from} kind={kindOf(item.from.placeKey)} />
          ) : (
            <div className="grid w-full grid-cols-[fit-content(43%)_minmax(1.25rem,1fr)_fit-content(43%)] items-center gap-2">
              <End name={names.from} kind={kindOf(item.from.placeKey)} />
              <span aria-hidden className="flex items-center text-muted-foreground">
                <span className="flex-1 border-t border-dashed border-current opacity-60" />
                <ChevronRight className="-ml-1.5 size-3.5" />
              </span>
              <End name={names.to} kind={kindOf(item.to.placeKey)} />
            </div>
          ))}
      </div>
    </>
  );
}

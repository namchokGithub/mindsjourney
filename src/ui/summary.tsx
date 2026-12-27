import { Button } from '@/components/ui/button';
import { useEffect } from 'react';
import { cn } from '@/lib/utils';
import { copy } from '@/copy';
import { DAY_MS } from '@/domain/time';
import { TRANSPORT_MODES, type TransportMode } from '@/domain/types';
import { showPlace } from '@/globe/camera-store';
import { useMapLayerStore } from '@/globe/map-layers';
import { HEAT_COLORS, MODE_COLORS, TRIP_COLORS } from '@/globe/palette';
import { hideModes, requestNewGround, selectPlace, toggleMode, useViewStore } from '@/view/store';
import { sameTrips } from '@/view/trips';
import type { JourneyView, PlaceSummary } from '@/view/types';
import { Figure } from './figure';
import { formatCount, formatDay, formatKm, formatKm2, formatTime } from './format';
import { MODE_ICONS } from '@/globe/mode-icons';
import { showTrip } from './show-trip';

const TOP_PLACES = 5;
const TOP_FLOWS = 5;
const TOP_CITIES = 8;

function Ramp(props: { title: string; colors: string[]; from: string; to: string }) {
  return (
    <div className="text-xs text-muted-foreground">
      {props.title}
      <div className="mt-1 flex items-center gap-2 tabular-nums">
        {props.from}
        <span
          aria-hidden
          className="h-1.5 flex-1 rounded-full"
          style={{ background: `linear-gradient(to right, ${props.colors.join(', ')})` }}
        />
        {props.to}
      </div>
    </div>
  );
}

function Exploration({ view }: { view: JourneyView }) {
  const newGround = useViewStore((state) => state.newGround);
  const { cities } = view.statistics;
  const { fromDay } = view.range;
  // A new view can have the same date range but other transport modes.
  useEffect(() => requestNewGround(view.range), [view]);

  return (
    <section>
      <h3 className="mb-1.5 font-medium">{copy.map.layers.exploration.name}</h3>
      <dl>
        <Figure label={copy.stats.explored} value={formatKm2(view.explored.km2)} />
        {(!newGround || newGround.km2 !== null) && (
          <Figure
            label={copy.stats.newGround(formatDay(fromDay * DAY_MS, 0))}
            value={newGround ? formatKm2(newGround.km2 ?? 0) : copy.stats.measuring}
          />
        )}
        <Figure label={copy.stats.cities} value={formatCount(cities.length)} />
      </dl>
      <div className="flex flex-col gap-1.5 text-xs leading-relaxed text-muted-foreground">
        {cities.length > 0 && (
          <p>
            {cities.slice(0, TOP_CITIES).join(', ')}
            {cities.length > TOP_CITIES && copy.stats.moreCities(cities.length - TOP_CITIES)}
          </p>
        )}
        <p>{copy.stats.exploredHint}</p>
      </div>
    </section>
  );
}

export function Summary({
  view,
  hiddenModes,
  nameOf,
  countryNames,
}: {
  view: JourneyView;
  hiddenModes: TransportMode[];
  nameOf: (place: PlaceSummary) => string;
  countryNames: ReadonlyMap<string, string>;
}) {
  const { statistics, places } = view;
  const layer = useMapLayerStore((state) => state.name);
  const { modes } = statistics;
  const shownModes = modes.filter(({ mode }) => !hiddenModes.includes(mode)).length;
  const longest = modes[0]?.meters || 1;
  const topPlaces = [...places].sort((a, b) => b.visits - a.visits).slice(0, TOP_PLACES);

  return (
    <div className="flex flex-col gap-5 text-sm">
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span className="text-3xl font-semibold tracking-tight tabular-nums">
          {formatKm(statistics.meters)}
        </span>
        <span className="text-muted-foreground">{copy.stats.distance}</span>
      </p>
      <div>
        <dl className="grid grid-cols-2 gap-x-5">
          <Figure label={copy.stats.days} value={formatCount(statistics.daysWithData)} />
          <Figure label={copy.stats.visits} value={formatCount(statistics.visits)} />
          <Figure label={copy.stats.places} value={formatCount(statistics.places)} />
          <Figure
            label={copy.stats.countries}
            value={formatCount(statistics.countryCodes.length)}
          />
        </dl>
        {statistics.countryCodes.length > 0 && (
          <p className="text-xs leading-relaxed text-muted-foreground">
            {statistics.countryCodes.map((code) => countryNames.get(code) ?? code).join(', ')}
          </p>
        )}
      </div>

      {layer === 'frequency' && statistics.modes.length > 0 && (
        <Ramp
          title={copy.stats.trips}
          colors={TRIP_COLORS}
          from="1"
          to={formatCount(Math.round(view.maxTrips))}
        />
      )}
      {layer === 'exploration' && <Exploration view={view} />}
      {layer === 'flow' && (
        <div className="flex flex-col gap-2 text-xs text-muted-foreground">
          {view.flows.length === 0 ? (
            <p>{copy.stats.noFlow}</p>
          ) : (
            <>
              <Ramp
                title={copy.stats.flow}
                colors={TRIP_COLORS}
                from="1"
                to={formatCount(view.flows[0].trips)}
              />
              <p className="leading-relaxed">{copy.stats.flowHint}</p>
              <ul className="flex flex-col text-sm text-foreground">
                {view.flows.slice(0, TOP_FLOWS).map((flow) => (
                  <li key={`${flow.from.placeKey} ${flow.to.placeKey}`}>
                    <button
                      type="button"
                      className="row-button flex items-baseline justify-between gap-3"
                      onClick={() =>
                        showTrip(view, sameTrips(view.items, { from: flow.from, to: flow.to })[0])
                      }
                    >
                      <span className="text-left">
                        {copy.stats.flowPair(nameOf(flow.from), nameOf(flow.to))}
                      </span>
                      <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                        {formatCount(flow.trips)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
      {layer === 'heatmap' && places.length > 0 && (
        <Ramp
          title={copy.stats.stay}
          colors={HEAT_COLORS}
          from="0"
          to={copy.stats.hours(formatCount(Math.ceil(view.maxPlaceMilliseconds / 3_600_000)))}
        />
      )}

      {statistics.modes.length > 0 && (
        <section>
          <div className="mb-1 flex items-center">
            <h3 className="flex-1 font-medium">{copy.stats.transport}</h3>
            {[
              { text: copy.stats.showAllModes, hidden: [], isDone: shownModes === modes.length },
              // Also the modes that only another date range has, so that it does not bring one back.
              {
                text: copy.stats.hideAllModes,
                hidden: [...TRANSPORT_MODES],
                isDone: shownModes === 0,
              },
            ].map(({ text, hidden, isDone }) => (
              <Button
                key={text}
                size="xs"
                variant="ghost"
                // A disabled button would lose the keyboard focus after its own click.
                aria-disabled={isDone}
                onClick={() => !isDone && hideModes(hidden)}
                className="text-muted-foreground last:-mr-2 aria-disabled:cursor-default aria-disabled:opacity-45 pointer-coarse:min-h-11"
              >
                {text}
              </Button>
            ))}
          </div>
          <ul className="flex flex-col">
            {statistics.modes.map(({ mode, meters, milliseconds }) => {
              const Icon = MODE_ICONS[mode];
              const isShown = !hiddenModes.includes(mode);
              return (
                <li key={mode}>
                  <button
                    type="button"
                    aria-pressed={isShown}
                    aria-label={copy.stats.showMode(copy.modes[mode])}
                    onClick={() => toggleMode(mode)}
                    className={cn(
                      'row-button grid grid-cols-[1.25rem_1fr_7.5rem] items-center gap-x-2',
                      !isShown && 'opacity-45',
                    )}
                  >
                    <Icon aria-hidden className="size-4" style={{ color: MODE_COLORS[mode] }} />
                    <span className={cn('text-left', !isShown && 'line-through')}>
                      {copy.modes[mode]}
                    </span>
                    <span className="text-right tabular-nums">{formatKm(meters)}</span>
                    <span className="col-start-2 h-1 overflow-hidden rounded-full bg-white/8">
                      <span
                        className="block h-full rounded-full"
                        style={{
                          width: `${(meters / longest) * 100}%`,
                          background: MODE_COLORS[mode],
                        }}
                      />
                    </span>
                    <span className="text-right text-xs text-muted-foreground">
                      {formatTime(milliseconds)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <ul className="mt-3 flex flex-col gap-1 text-xs text-muted-foreground">
            <li className="flex items-center gap-2">
              <span aria-hidden className="w-6 border-t-2 border-foreground" />
              {copy.stats.recorded}
            </li>
            <li className="flex items-center gap-2">
              <span aria-hidden className="w-6 border-t-2 border-dashed border-foreground/70" />
              {copy.stats.estimated}
            </li>
          </ul>
        </section>
      )}

      {topPlaces.length > 0 && (
        <section>
          <h3 className="mb-1.5 font-medium">{copy.stats.topPlaces}</h3>
          <ul className="flex flex-col">
            {topPlaces.map((place) => (
              <li key={place.placeKey}>
                <button
                  type="button"
                  className="row-button flex items-baseline justify-between gap-3"
                  onClick={() => {
                    showPlace(place.at);
                    selectPlace(place.placeKey);
                  }}
                >
                  <span className="truncate">{nameOf(place)}</span>
                  <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                    {copy.place.visits(place.visits)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

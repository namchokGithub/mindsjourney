import { ChevronDown, CloudOff, RotateCcw } from 'lucide-react';
import { Collapsible, ToggleGroup } from 'radix-ui';
import { type ReactNode, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { copy } from '@/copy';
import { MAP_LAYER_NAMES, setMapLayer, useMapLayerStore } from '@/globe/map-layers';
import type { PackGroup } from '@/globe/map-packs';
import { resetMap, useIsMapDefault } from '@/globe/map-settings';
import {
  MAP_STYLE_NAMES,
  type MapStyleName,
  setMapStyle,
  useDrawnStyleStore,
  useMapStyleStore,
} from '@/globe/map-styles';
import { refreshSavedPacks } from '@/globe/pack-store';
import { setPoi, usePoiStore } from '@/globe/poi-store';
import { createSavedChoice } from '@/globe/saved-choice';
import { type StreetChoice, setStreets, useStreetsStore } from '@/globe/street-store';
import { cn } from '@/lib/utils';
import { LayerPicture } from './layer-picture';
import { PackBadge, PackDownloads } from './pack-status';
import { Switch } from './switch';
import { useIsOnline } from './use-is-online';

const STYLE_PACKS: Partial<Record<MapStyleName, PackGroup>> = {
  geo: 'geo',
  satellite: 'satellite',
};
/** From nothing to everything. */
const STREET_ORDER: readonly StreetChoice[] = ['off', 'main', 'all'];
const STREET_PACKS: Partial<Record<StreetChoice, PackGroup>> = { main: 'roads', all: 'streets' };

const sectionChoice = (name: string) =>
  createSavedChoice(`mindsjourney.map-section.${name}`, ['open', 'closed']);
const SECTIONS = {
  style: sectionChoice('style'),
  ground: sectionChoice('ground'),
  layer: sectionChoice('layer'),
};

/** A group that folds away. Folded, it still shows its choice and its downloads. */
function Section({
  name,
  value,
  packs = [],
  children,
}: {
  name: keyof typeof SECTIONS;
  value: string;
  packs?: readonly PackGroup[];
  children: ReactNode;
}) {
  const { useChoice, choose } = SECTIONS[name];
  const isOpen = useChoice((state) => state.name) === 'open';
  return (
    <Collapsible.Root
      open={isOpen}
      onOpenChange={(isOpen) => choose(isOpen ? 'open' : 'closed')}
      className="border-t border-border py-1 first:border-t-0"
    >
      <h3>
        <Collapsible.Trigger className="row-button group flex items-center gap-2 text-left text-xs font-medium">
          <span className="flex-1">{copy.map.sections[name]}</span>
          {!isOpen && <span className="truncate text-muted-foreground">{value}</span>}
          <ChevronDown
            aria-hidden
            className="size-4 text-muted-foreground transition-transform group-data-[state=open]:rotate-180 motion-reduce:transition-none"
          />
        </Collapsible.Trigger>
      </h3>
      {/* The space at the sides keeps the focus rings from being cut. */}
      <Collapsible.Content className="-mx-1 overflow-hidden px-1 data-[state=closed]:animate-collapsible-up data-[state=open]:animate-collapsible-down motion-reduce:animate-none!">
        <div className="flex flex-col gap-2 pt-1 pb-2">{children}</div>
      </Collapsible.Content>
      <PackDownloads
        groups={packs}
        className="pb-2"
        itemClassName="rounded-lg border border-border"
      />
    </Collapsible.Root>
  );
}

/**
 * One choice out of a few. The arrow keys only move the focus, because choosing can start a large
 * download.
 */
function Picker<Name extends string>({
  title,
  names,
  current,
  onChoose,
  className,
  itemClassName,
  children,
}: {
  title: string;
  names: readonly Name[];
  current: Name;
  onChoose: (name: Name) => void;
  className: string;
  itemClassName: string;
  children: (name: Name) => ReactNode;
}) {
  return (
    <ToggleGroup.Root
      type="single"
      aria-label={title}
      value={current}
      // Empty when the user clicks the current choice again.
      onValueChange={(name) => name && onChoose(name as Name)}
      className={className}
    >
      {names.map((name) => (
        <ToggleGroup.Item
          key={name}
          value={name}
          className={cn(
            'cursor-pointer text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring',
            itemClassName,
          )}
        >
          {children(name)}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}

const TILE =
  'group flex min-w-0 flex-col gap-1.5 rounded-lg p-1 text-center text-muted-foreground transition-colors hover:text-foreground data-[state=on]:font-medium data-[state=on]:text-foreground';
const TILE_PICTURE =
  'relative block overflow-hidden rounded-md bg-background ring-1 ring-white/15 transition-shadow group-hover:ring-white/40 group-data-[state=on]:ring-2 group-data-[state=on]:ring-ring';

function StylePicker({ current }: { current: MapStyleName }) {
  const isDrawn = useDrawnStyleStore((state) => state.name === current);
  return (
    <>
      <Picker
        title={copy.map.sections.style}
        names={MAP_STYLE_NAMES}
        current={current}
        onChoose={setMapStyle}
        className="-mx-1 grid grid-cols-4"
        itemClassName={TILE}
      >
        {(name) => {
          const pack = STYLE_PACKS[name];
          return (
            <>
              <span className={TILE_PICTURE}>
                <img
                  src={`${import.meta.env.BASE_URL}images/map-styles/${name}.webp`}
                  alt=""
                  width={240}
                  height={180}
                  className="block aspect-4/3 w-full object-cover"
                />
                {pack && (
                  <PackBadge
                    group={pack}
                    className="absolute bottom-0.5 left-0.5 rounded-sm bg-background/85 px-1 py-0.5 text-foreground"
                  />
                )}
              </span>
              {copy.map.styles[name].name}
            </>
          );
        }}
      </Picker>
      <p className="flex justify-between gap-2 text-xs text-muted-foreground">
        {copy.map.styles[current].hint}
        {/* Most styles are there before the delay ends. */}
        {!isDrawn && (
          <span className="shrink-0 animate-[update-bar-show_0.2s_0.3s_forwards] opacity-0">
            {copy.map.states.loading}
          </span>
        )}
      </p>
    </>
  );
}

function StreetPicker({ current }: { current: StreetChoice }) {
  return (
    <Picker
      title={copy.map.roads}
      names={STREET_ORDER}
      current={current}
      onChoose={setStreets}
      className="grid grid-cols-3 gap-0.5 rounded-lg bg-background/60 p-0.5 ring-1 ring-border"
      itemClassName="flex min-h-11 flex-col items-center justify-center gap-1 rounded-md text-muted-foreground transition-colors hover:text-foreground data-[state=on]:bg-secondary data-[state=on]:font-medium data-[state=on]:text-foreground"
    >
      {(name) => {
        const pack = STREET_PACKS[name];
        return (
          <>
            {copy.map.streets[name]}
            {pack && <PackBadge group={pack} className="font-normal" />}
          </>
        );
      }}
    </Picker>
  );
}

export function ResetMapButton() {
  const isDefault = useIsMapDefault();
  return (
    <Button
      size="sm"
      variant="ghost"
      aria-label={copy.map.reset}
      // A disabled button would lose the keyboard focus after its own click.
      aria-disabled={isDefault}
      onClick={resetMap}
      className="aria-disabled:cursor-default aria-disabled:opacity-45"
    >
      <RotateCcw />
      {copy.map.resetShort}
    </Button>
  );
}

/** Every choice about the map. The globe behind it shows a change at once. */
export function MapPanel() {
  const style = useMapStyleStore((state) => state.name);
  const layer = useMapLayerStore((state) => state.name);
  const streets = useStreetsStore((state) => state.name);
  const hasPoi = usePoiStore((state) => state.name) === 'on';
  const isOnline = useIsOnline();
  useEffect(() => void refreshSavedPacks(), []);

  return (
    <div className="flex flex-col text-sm">
      {!isOnline && (
        <p role="status" className="flex items-center gap-2 pb-2 text-xs text-muted-foreground">
          <CloudOff aria-hidden className="size-4 shrink-0" />
          {copy.map.offline}
        </p>
      )}
      <Section name="style" value={copy.map.styles[style].name} packs={['geo', 'satellite']}>
        <StylePicker current={style} />
      </Section>
      <Section
        name="ground"
        value={copy.map.groundValue(copy.map.streets[streets], hasPoi)}
        packs={['roads', 'streets', 'poi']}
      >
        <StreetPicker current={streets} />
        <Switch
          text={{ name: copy.map.poi.name, hint: copy.map.poi.hint }}
          extra={<PackBadge group="poi" />}
          isOn={hasPoi}
          onChange={(isOn) => setPoi(isOn ? 'on' : 'off')}
        />
      </Section>
      <Section name="layer" value={copy.map.layers[layer].name}>
        <Picker
          title={copy.map.sections.layer}
          names={MAP_LAYER_NAMES}
          current={layer}
          onChoose={setMapLayer}
          className="-mx-1 grid grid-cols-3"
          itemClassName={TILE}
        >
          {(name) => (
            <>
              <span className={TILE_PICTURE}>
                <LayerPicture layer={name} />
              </span>
              {copy.map.layers[name].name}
            </>
          )}
        </Picker>
        <p className="text-xs text-muted-foreground">{copy.map.layers[layer].hint}</p>
      </Section>
    </div>
  );
}

import { Globe2, Layers, LocateFixed, Minus, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { copy } from '@/copy';
import { setFollowing, showCap, useCameraStore, zoomBy } from '@/globe/camera-store';
import { MAP_LAYER_NAMES, setMapLayer, useMapLayerStore } from '@/globe/map-layers';
import { MAP_STYLE_NAMES, setMapStyle, useMapStyleStore } from '@/globe/map-styles';
import { setPoi, usePoiStore } from '@/globe/poi-store';
import { STREET_CHOICES, setStreets, useStreetsStore } from '@/globe/street-store';
import { cn } from '@/lib/utils';
import type { JourneyView } from '@/view/types';
import { PackStatus } from './pack-status';

function Choices<Name extends string>({
  title,
  names,
  texts,
  current,
  onChoose,
}: {
  title: string;
  names: readonly Name[];
  texts: Record<Name, { name: string; hint: string }>;
  current: Name;
  onChoose: (name: Name) => void;
}) {
  return (
    <div role="group" aria-label={title} className="flex flex-col gap-1">
      <h3 className="text-xs font-medium text-muted-foreground">{title}</h3>
      {names.map((name) => (
        <button
          key={name}
          type="button"
          aria-pressed={name === current}
          onClick={() => onChoose(name)}
          className={cn('row-button mx-0 w-full text-left', name === current && 'bg-white/8')}
        >
          <span className="block font-medium">{texts[name].name}</span>
          <span className="block text-xs text-muted-foreground">{texts[name].hint}</span>
        </button>
      ))}
    </div>
  );
}

function Switch({
  text,
  isOn,
  onChange,
}: {
  text: { name: string; hint: string };
  isOn: boolean;
  onChange: (isOn: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={isOn}
      aria-label={text.name}
      onClick={() => onChange(!isOn)}
      className="row-button mx-0 flex w-full items-center gap-3 text-left"
    >
      <span className="flex-1">
        <span className="block font-medium">{text.name}</span>
        <span className="block text-xs text-muted-foreground">{text.hint}</span>
      </span>
      <span
        aria-hidden
        className={cn(
          'flex h-5 w-9 shrink-0 rounded-full p-0.5 transition-colors',
          isOn ? 'bg-ring' : 'bg-white/15',
        )}
      >
        <span
          className={cn(
            'size-4 rounded-full bg-foreground transition-transform motion-reduce:transition-none',
            isOn && 'translate-x-4',
          )}
        />
      </span>
    </button>
  );
}

function MapPicker() {
  const style = useMapStyleStore((state) => state.name);
  const layer = useMapLayerStore((state) => state.name);
  const streets = useStreetsStore((state) => state.name);
  const hasPoi = usePoiStore((state) => state.name) === 'on';
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button size="icon-sm" variant="ghost" aria-label={copy.map.label}>
          <Layers />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="start"
        className="max-h-(--radix-popover-content-available-height) w-64 gap-4 overflow-y-auto p-3 text-sm"
      >
        <Choices
          title={copy.map.style}
          names={MAP_STYLE_NAMES}
          texts={copy.map.styles}
          current={style}
          onChoose={setMapStyle}
        />
        <Choices
          title={copy.map.roads}
          names={STREET_CHOICES}
          texts={copy.map.streets}
          current={streets}
          onChoose={setStreets}
        />
        <Switch
          text={copy.map.poi}
          isOn={hasPoi}
          onChange={(isOn) => setPoi(isOn ? 'on' : 'off')}
        />
        <Choices
          title={copy.map.layer}
          names={MAP_LAYER_NAMES}
          texts={copy.map.layers}
          current={layer}
          onChoose={setMapLayer}
        />
      </PopoverContent>
    </Popover>
  );
}

/** Shown after the user moved the camera away from the playback. */
export function FollowButton() {
  const isFollowing = useCameraStore((state) => state.isFollowing);
  if (isFollowing) return null;
  return (
    <Button size="sm" variant="secondary" onClick={() => setFollowing(true)}>
      <LocateFixed />
      <span className="max-sm:sr-only">{copy.camera.follow}</span>
    </Button>
  );
}

export function MapControls({ view }: { view: JourneyView }) {
  const { bounds } = view;
  return (
    <div className="relative flex items-center gap-2">
      {/* Above the scale bar. Out of the flow, so that the globe does not move for it. */}
      <PackStatus className="absolute bottom-full left-0 mb-12" />
      <div className="panel flex p-1">
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={copy.camera.zoomIn}
          onClick={() => zoomBy(0.5)}
        >
          <Plus />
        </Button>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={copy.camera.zoomOut}
          onClick={() => zoomBy(2)}
        >
          <Minus />
        </Button>
        {bounds && (
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={copy.camera.showAll}
            onClick={() => {
              setFollowing(false);
              showCap(bounds);
            }}
          >
            <Globe2 />
          </Button>
        )}
        <MapPicker />
      </div>
      <FollowButton />
    </div>
  );
}

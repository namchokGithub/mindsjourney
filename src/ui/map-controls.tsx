import { Globe2, Layers, LocateFixed, Minus, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { copy } from '@/copy';
import { setFollowing, showCap, useCameraStore, zoomBy } from '@/globe/camera-store';
import { MAP_STYLE_NAMES, setMapStyle, useMapStyleStore } from '@/globe/map-styles';
import { cn } from '@/lib/utils';
import type { JourneyView } from '@/view/types';

function MapStylePicker() {
  const current = useMapStyleStore((state) => state.name);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button size="icon-sm" variant="ghost" aria-label={copy.mapStyle.label}>
          <Layers />
        </Button>
      </PopoverTrigger>
      <PopoverContent side="top" align="start" className="w-64 gap-1 p-3 text-sm">
        {MAP_STYLE_NAMES.map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={name === current}
            onClick={() => setMapStyle(name)}
            className={cn('row-button mx-0 w-full text-left', name === current && 'bg-white/8')}
          >
            <span className="block font-medium">{copy.mapStyle.names[name]}</span>
            <span className="block text-xs text-muted-foreground">{copy.mapStyle.hints[name]}</span>
          </button>
        ))}
      </PopoverContent>
    </Popover>
  );
}

export function MapControls({ view }: { view: JourneyView }) {
  const isFollowing = useCameraStore((state) => state.isFollowing);
  const { bounds } = view;
  return (
    <div className="flex items-center gap-2">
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
        <MapStylePicker />
      </div>
      {!isFollowing && (
        <Button size="sm" variant="secondary" onClick={() => setFollowing(true)}>
          <LocateFixed />
          {copy.camera.follow}
        </Button>
      )}
    </div>
  );
}

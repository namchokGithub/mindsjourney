import { Globe2, Layers, LocateFixed, Minus, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { copy } from '@/copy';
import { followVehicle, useLostVehicleStore } from '@/globe/lost-vehicle';
import { usePlaybackStore } from '@/playback/store';
import { vehicleAt } from '@/view/vehicle-at';
import { ModeIcon } from './mode-icon';
import { setFollowing, showCap, useCameraStore, zoomBy } from '@/globe/camera-store';
import type { JourneyView } from '@/view/types';
import { MapPanel, ResetMapButton } from './map-panel';
import { PackDownloads } from './pack-status';
import { VehicleMenu } from './vehicle-menu';

/** The progress shows the download of its regions itself. */
const MAP_PACKS = ['geo', 'satellite', 'roads', 'streets', 'poi'] as const;

/** In a wide window the panel opens next to its button. */
function MapPopover({
  isOpen,
  onOpenChange,
}: {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
}) {
  return (
    <Popover open={isOpen} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button size="icon-sm" variant="ghost" data-tour="map" aria-label={copy.map.label}>
          <Layers />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="start"
        aria-label={copy.map.label}
        className="max-h-(--radix-popover-content-available-height) w-80 gap-1 overflow-y-auto p-3"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-medium">{copy.map.title}</h2>
          <ResetMapButton />
        </div>
        <MapPanel />
      </PopoverContent>
    </Popover>
  );
}

/** Shown after the user moved the camera away from the playback. It calls when the vehicle is lost. */
export function FollowButton({ view }: { view: JourneyView }) {
  const isLost = useLostVehicleStore((state) => state.isLost);
  const mode = usePlaybackStore(({ seconds }) => vehicleAt(view, seconds)?.mode);
  const isFollowing = useCameraStore((state) => state.isFollowing);
  if (isFollowing) return null;
  return (
    <Button
      data-follow
      size="sm"
      variant="secondary"
      aria-label={isLost ? copy.camera.followLost : copy.camera.follow}
      className={isLost ? 'is-calling' : undefined}
      onClick={() => followVehicle(view)}
    >
      {isLost && mode ? <ModeIcon mode={mode} className="mx-1 size-4" /> : <LocateFixed />}
      <span className="max-sm:sr-only max-md:group-data-side/stack:sr-only">
        {copy.camera.follow}
      </span>
    </Button>
  );
}

export function MapControls({
  view,
  isWide,
  isPanelOpen,
  showsDownloads,
  onPanelOpenChange,
}: {
  view: JourneyView;
  isWide: boolean;
  /** In a small window the panel is a sheet that the app shows below these buttons. */
  isPanelOpen: boolean;
  /** The panel is open and not collapsed, so it shows the downloads itself. */
  showsDownloads: boolean;
  onPanelOpenChange: (isOpen: boolean) => void;
}) {
  const { bounds } = view;
  return (
    <div className="relative flex items-center gap-2">
      {/* Above the scale bar. Out of the flow, so that the globe does not move for it. */}
      {!showsDownloads && (
        <PackDownloads
          groups={MAP_PACKS}
          className="absolute bottom-full left-0 mb-12"
          itemClassName="panel w-64"
        />
      )}
      {/* The narrowest phones need the space for the follow and the summary button. */}
      <div className="panel flex p-1 max-[350px]:*:w-9! max-[350px]:*:min-w-0! sideways:max-[36rem]:*:w-9! sideways:max-[36rem]:*:min-w-0!">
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
        {isWide ? (
          <MapPopover isOpen={isPanelOpen} onOpenChange={onPanelOpenChange} />
        ) : (
          <Button
            size="icon-sm"
            variant="ghost"
            data-tour="map"
            aria-label={copy.map.label}
            aria-expanded={isPanelOpen}
            onClick={() => onPanelOpenChange(!isPanelOpen)}
          >
            <Layers />
          </Button>
        )}
        <VehicleMenu />
      </div>
      <FollowButton view={view} />
    </div>
  );
}

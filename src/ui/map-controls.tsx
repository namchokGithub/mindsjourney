import { Globe2, LocateFixed, Minus, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { copy } from '@/copy';
import { setFollowing, showCap, useCameraStore, zoomBy } from '@/globe/camera-store';
import type { JourneyView } from '@/view/types';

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

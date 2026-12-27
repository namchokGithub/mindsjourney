import { useEffect } from 'react';
import { requestModelPictures, useSidePictures } from '@/globe/model-pictures';
import { useVehicleStyleStore } from '@/globe/vehicle-styles';
import { usePlaybackStore } from '@/playback/store';
import { vehicleAt } from '@/view/vehicle-at';
import type { JourneyView } from '@/view/types';

/** Side view of the model that travels now. Undefined with another vehicle style or before it is drawn. */
export function usePlayheadPicture(view: JourneyView): string | undefined {
  const isModel = useVehicleStyleStore((state) => state.name === 'model');
  const mode = usePlaybackStore((state) => vehicleAt(view, state.seconds)?.mode);
  const picture = useSidePictures((state) => mode && state[mode]);
  useEffect(() => {
    if (isModel) requestModelPictures();
  }, [isModel]);
  return isModel ? picture : undefined;
}

/** Dims what is still to come. During playback a soft light runs along the track to the playhead. */
export function TrackMotion() {
  const isPlaying = usePlaybackStore((state) => state.status === 'playing');
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-x-2 top-1/2 h-2 -translate-y-1/2 overflow-hidden rounded-full"
    >
      <div className="at-playhead absolute inset-0">
        <div className="absolute inset-0 bg-card/55" />
        {isPlaying && (
          <div className="absolute inset-y-0 right-full w-32 overflow-hidden motion-reduce:hidden">
            <div className="track-light h-full bg-linear-to-r from-transparent via-white/45 to-transparent" />
          </div>
        )}
      </div>
    </div>
  );
}

/** Stands in for the thumb of the range input, which stays below it for the pointer and the keyboard. */
export function PlayheadModel({ picture }: { picture: string }) {
  const isPlaying = usePlaybackStore((state) => state.status === 'playing');
  return (
    <div
      aria-hidden
      className="at-playhead pointer-events-none absolute inset-x-2 top-1/2 peer-focus-visible:[&>span]:ring-2"
    >
      <span className="absolute -top-7 -left-4 size-8 rounded-full ring-ring">
        <img
          key={picture}
          src={picture}
          alt=""
          className={`playhead-model size-full animate-in duration-150 fade-in-0 zoom-in-75 motion-reduce:animate-none ${isPlaying ? 'is-moving' : ''}`}
        />
      </span>
    </div>
  );
}

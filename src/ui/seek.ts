import { focusOn } from '@/globe/camera-store';
import { sendPlayback } from '@/playback/store';
import { locate } from '@/view/locate';
import { useViewStore } from '@/view/store';

/** Moves the playhead and brings the camera to that part of the journey, also while paused. */
export function seekTo(seconds: number) {
  sendPlayback({ type: 'seek', seconds });
  const { view } = useViewStore.getState();
  const at = view && locate(view, seconds);
  if (at) focusOn(view.items[at.itemIndex].cap, at.position);
}

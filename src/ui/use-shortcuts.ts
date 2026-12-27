import { useEffect } from 'react';
import { sendPlayback, usePlaybackStore } from '@/playback/store';
import { clearSelection } from '@/view/store';
import { seekTo } from './seek';

const STEP_SHARE = 0.02;
/** These elements use Space or the arrow keys themselves. */
const INTERACTIVE =
  'input, textarea, select, button, a, summary, [role="dialog"], [role="listbox"]';

/** Space toggles playback. The arrow keys scrub. Escape leaves the selected place or trip. */
export function useShortcuts() {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.target instanceof Element && event.target.closest(INTERACTIVE)) return;
      const { seconds, duration } = usePlaybackStore.getState();
      const step = Math.max(1, duration * STEP_SHARE);
      if (event.key === ' ') sendPlayback({ type: 'toggle' });
      else if (event.key === 'ArrowRight') seekTo(Math.min(duration, seconds + step));
      else if (event.key === 'ArrowLeft') seekTo(Math.max(0, seconds - step));
      else if (event.key === 'Escape') clearSelection();
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}

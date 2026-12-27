import { useEffect } from 'react';
import { sendPlayback, usePlaybackStore } from '@/playback/store';
import { clearSelection } from '@/view/store';
import { seekTo } from './seek';

const STEP_SHARE = 0.02;
/** These elements use Space or the arrow keys themselves. */
const INTERACTIVE =
  'input, textarea, select, button, a, summary, [role="dialog"], [role="listbox"]';

/** Only here does a letter or Escape mean something else. */
const TYPING =
  'input:not([type="range"]), textarea, [role="dialog"], [role="alertdialog"], [role="listbox"]';

/**
 * Space toggles playback. The arrow keys scrub. F hides and shows the panels. Escape shows the
 * panels, or leaves the selected place or trip.
 */
export function useShortcuts(isFocusMode: boolean, setFocusMode: (isOn: boolean) => void) {
  useEffect(() => {
    /** True when the key changed the focus mode. Works on buttons too, because they ignore it. */
    const changeFocusMode = (key: string) => {
      const isLeaving = isFocusMode && key === 'Escape';
      if (!isLeaving && key.toLowerCase() !== 'f') return false;
      setFocusMode(!isFocusMode);
      return true;
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest(TYPING)) return;
      if (!event.repeat && changeFocusMode(event.key)) return event.preventDefault();
      if (target?.closest(INTERACTIVE)) return;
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
  }, [isFocusMode, setFocusMode]);
}

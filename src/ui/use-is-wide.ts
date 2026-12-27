import { useSyncExternalStore } from 'react';

function createMediaHook(text: string) {
  const query = matchMedia(text);
  const subscribe = (onChange: () => void) => {
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  };
  return () => useSyncExternalStore(subscribe, () => query.matches);
}

/**
 * True when the details have a column of their own at the right side. Must match the `lg`
 * breakpoint of Tailwind and the camera rig.
 */
export const useIsWide = createMediaHook('(min-width: 64rem)');

/** True on a phone on its side. Must match the `sideways` variant in `index.css`. */
export const useIsSideways = createMediaHook(
  '(max-height: 31rem) and (min-width: 35rem) and (width < 64rem)',
);

export const useIsTouch = createMediaHook('(pointer: coarse)');

import { useSyncExternalStore } from 'react';

/** Must match the `lg` breakpoint of Tailwind and the camera rig. */
const query = matchMedia('(min-width: 64rem)');

const subscribe = (onChange: () => void) => {
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
};

/** True when the details have a column of their own at the right side. */
export const useIsWide = () => useSyncExternalStore(subscribe, () => query.matches);

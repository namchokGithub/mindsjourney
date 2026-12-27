import { useSyncExternalStore } from 'react';

const EVENTS = ['online', 'offline'];

const subscribe = (onChange: () => void) => {
  for (const event of EVENTS) addEventListener(event, onChange);
  return () => {
    for (const event of EVENTS) removeEventListener(event, onChange);
  };
};

export const useIsOnline = () => useSyncExternalStore(subscribe, () => navigator.onLine);

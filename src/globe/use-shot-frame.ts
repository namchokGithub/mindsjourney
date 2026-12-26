import { useFrame } from '@react-three/fiber';
import { createContext, type RefObject, use } from 'react';
import type { Shot } from './camera-model';

/** What the camera shows in the current frame. The rig writes it before other layers read it. */
export const ShotContext = createContext<RefObject<Shot> | null>(null);

export function useShot(): RefObject<Shot> {
  const shot = use(ShotContext);
  if (!shot) throw new Error('useShot needs a ShotContext');
  return shot;
}

export function useShotFrame(update: (shot: Shot, deltaSeconds: number) => void) {
  const shot = useShot();
  useFrame((_, delta) => update(shot.current, delta));
}

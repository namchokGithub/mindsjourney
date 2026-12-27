import { useThree } from '@react-three/fiber';
import { type RefObject, useEffect } from 'react';
import { useFogRoutesStore } from './fog-routes';
import { useMapLayerStore } from './map-layers';
import { usePoiStore } from './poi-store';
import { useStreetsStore } from './street-store';
import { useVehicleStyleStore } from './vehicle-styles';

const FADE_MS = 400;
/** The old picture stays for a moment, so that the new one is drawn before the old one goes. */
const HOLD_SHARE = 0.15;

let keepPicture: (() => void) | null = null;

/** Call right before the map changes its look. The current picture then fades into the new one. */
export const crossfadeMap = () => keepPicture?.();

/**
 * Copies the globe to a canvas above it and fades that copy out. This way every surface, line, and
 * layer changes smoothly without a fade of its own.
 */
export function Crossfade({ canvas }: { canvas: RefObject<HTMLCanvasElement | null> }) {
  const { gl, scene, camera } = useThree();

  useEffect(() => {
    keepPicture = () => {
      const copy = canvas.current;
      const context = copy?.getContext('2d');
      if (!copy || !context || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const { width, height } = gl.domElement;
      const running = copy.getAnimations();
      const isFading = running.length > 0 && copy.width === width && copy.height === height;
      const shown = isFading ? Number(getComputedStyle(copy).opacity) : 0;
      for (const animation of running) animation.cancel();
      // The browser clears the drawing buffer after each frame, so draw and copy in one go.
      gl.render(scene, camera);
      if (!isFading) {
        copy.width = width;
        copy.height = height;
      }
      // During a fade the user sees a mix of both pictures, so the next fade starts from that mix.
      context.globalAlpha = 1 - shown;
      context.drawImage(gl.domElement, 0, 0);
      context.globalAlpha = 1;
      const animation = copy.animate(
        [{ opacity: 1 }, { opacity: 1, offset: HOLD_SHARE }, { opacity: 0 }],
        FADE_MS,
      );
      // A canvas of the size of the window holds many megabytes.
      animation.onfinish = () => (copy.width = copy.height = 0);
    };
    // A store tells its listeners before React draws the change. The map style has to load its
    // surface first, so `Earth` starts that fade.
    const stops = [
      useMapLayerStore.subscribe(crossfadeMap),
      useStreetsStore.subscribe(crossfadeMap),
      usePoiStore.subscribe(crossfadeMap),
      useFogRoutesStore.subscribe(crossfadeMap),
      useVehicleStyleStore.subscribe(crossfadeMap),
    ];
    return () => {
      keepPicture = null;
      for (const stop of stops) stop();
    };
  }, [canvas, gl, scene, camera]);

  return null;
}

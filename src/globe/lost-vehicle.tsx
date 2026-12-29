import { useThree } from '@react-three/fiber';
import { type RefObject, useEffect, useRef } from 'react';
import { type PerspectiveCamera, Vector3 } from 'three';
import { create } from 'zustand';
import { GLOBE_RADIUS } from '@/domain/geo';
import { usePlaybackStore } from '@/playback/store';
import type { JourneyView } from '@/view/types';
import { vehicleAt } from '@/view/vehicle-at';
import { type Box, centerOf, isInside, placeArrow } from './arrow-place';
import { setFollowing, steerTo, useCameraStore } from './camera-store';
import { followShot } from './follow-shot';
import { MODE_ICONS } from './mode-icons';
import { TURNS, useTurnedPictures } from './model-pictures';
import { MODE_COLORS } from './palette';
import { useShotFrame } from './use-shot-frame';
import { useVehicleStyleStore } from './vehicle-styles';

/** A vehicle at the very edge would otherwise switch the signs on and off. */
const SETTLE_MS = 300;
/** Space between the window and the panels at the bottom. */
const PANEL_GAP = 16;

/** True while the camera does not follow and the vehicle is out of view or behind a panel. */
export const useLostVehicleStore = create<{ isLost: boolean }>(() => ({ isLost: false }));

/** The playback moves the camera only while it runs, so this also brings a waiting vehicle back. */
export function followVehicle(view: JourneyView) {
  const { seconds, speed } = usePlaybackStore.getState();
  const shot = followShot(view, seconds, speed);
  setFollowing(true);
  if (shot) steerTo(shot);
}

const boxesOfControls = (): Box[] =>
  [...document.querySelectorAll('[data-over-globe]')].map((element) =>
    element.getBoundingClientRect(),
  );

/** Looks for the vehicle in every drawn frame, and moves the arrow that points to it. */
export function LostVehicleWatch({
  view,
  arrow,
}: {
  view: JourneyView;
  arrow: RefObject<HTMLButtonElement | null>;
}) {
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const size = useThree((state) => state.size);
  const seen = useRef({ isOut: false, timer: 0 });
  useEffect(() => {
    const { current } = seen;
    return () => {
      window.clearTimeout(current.timer);
      current.isOut = false;
      useLostVehicleStore.setState({ isLost: false });
    };
  }, []);

  useShotFrame(({ center }) => {
    const { isFollowing, covered } = useCameraStore.getState();
    const vehicle = isFollowing ? null : vehicleAt(view, usePlaybackStore.getState().seconds);
    const area = {
      left: 0,
      top: covered.top,
      right: size.width - covered.right,
      bottom: size.height - covered.bottom - PANEL_GAP,
    };
    let isOut = false;
    // An arrow must not point to a hidden place.
    if (vehicle && !vehicle.isHidden) {
      const at = new Vector3(...vehicle.position);
      const isFacing = at.dot(camera.position) > GLOBE_RADIUS * GLOBE_RADIUS;
      const isAhead = at.clone().applyMatrix4(camera.matrixWorldInverse).z < 0;
      const point = at.clone().project(camera);
      const x = ((point.x + 1) / 2) * size.width;
      const y = ((1 - point.y) / 2) * size.height;
      isOut = !isFacing || !isAhead || !isInside(x, y, area);
      if (isOut && arrow.current) {
        let [dx, dy] = [x - centerOf(area).x, y - centerOf(area).y];
        if (!isFacing || !isAhead) {
          // Such a point has no useful pixel, so take the shortest way over the ground.
          const middle = new Vector3(...center);
          const way = at.addScaledVector(middle, -at.dot(middle));
          dx = way.dot(new Vector3().setFromMatrixColumn(camera.matrixWorld, 0));
          dy = -way.dot(camera.up);
        }
        const clear = {
          ...area,
          left: covered.edge,
          right: size.width - Math.max(covered.edge, covered.right),
        };
        const place = placeArrow(dx, dy, clear, boxesOfControls());
        const { style } = arrow.current;
        style.transform = `translate(${place.x.toFixed(1)}px, ${place.y.toFixed(1)}px)`;
        style.setProperty('--turn', `${place.angle}rad`);
        const turn = Math.round((place.angle / (2 * Math.PI)) * TURNS);
        style.setProperty('--picture', String((turn + TURNS) % TURNS));
      }
    }
    if (isOut === seen.current.isOut) return;
    seen.current.isOut = isOut;
    window.clearTimeout(seen.current.timer);
    const report = () => useLostVehicleStore.setState({ isLost: isOut });
    if (isFollowing) report();
    else seen.current.timer = window.setTimeout(report, SETTLE_MS);
  });

  return null;
}

/** Shows the vehicle, turned the same way as the arrow. Does the same as the follow button, so the keyboard and screen readers skip it. */
export function LostVehicleArrow({
  view,
  ref,
}: {
  view: JourneyView;
  ref: RefObject<HTMLButtonElement | null>;
}) {
  const isLost = useLostVehicleStore((state) => state.isLost);
  const mode = usePlaybackStore(({ seconds }) => vehicleAt(view, seconds)?.mode);
  const isModel = useVehicleStyleStore((state) => state.name === 'model');
  const picture = useTurnedPictures((state) => (isModel && mode ? state[mode] : undefined));
  if (!mode) return null;
  const Icon = MODE_ICONS[mode];
  return (
    <button
      ref={ref}
      type="button"
      aria-hidden
      tabIndex={-1}
      onClick={() => followVehicle(view)}
      style={{ color: MODE_COLORS[mode] }}
      className={`absolute top-0 left-0 -mt-7 -ml-7 grid size-14 cursor-pointer place-items-center transition-opacity duration-200 motion-reduce:transition-none ${isLost ? '' : 'pointer-events-none opacity-0'}`}
    >
      <span className="absolute inset-0 rotate-(--turn)">
        <svg viewBox="0 0 56 56" className="size-full">
          <path d="M55 28 45 20.5v15z" fill="currentColor" stroke="var(--background)" />
        </svg>
      </span>
      <span className="grid size-10 place-items-center rounded-full border border-current bg-card/90 shadow-lg shadow-black/40">
        {picture ? (
          <span
            className="size-8.5"
            style={{
              backgroundImage: `url(${picture})`,
              backgroundSize: `${TURNS * 100}% 100%`,
              backgroundPositionX: `calc(var(--picture) * 100% / ${TURNS - 1})`,
            }}
          />
        ) : (
          <Icon className="size-5" />
        )}
      </span>
    </button>
  );
}

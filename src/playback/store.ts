import gsap from 'gsap';
import { create } from 'zustand';
import {
  type PlaybackEvent,
  type PlaybackState,
  INITIAL_PLAYBACK,
  reducePlayback,
} from './machine';

/**
 * `seconds` changes on every frame while playing. Components must select other fields, or use
 * `usePlaybackStore.subscribe` and write to a ref.
 */
export const usePlaybackStore = create<PlaybackState>(() => INITIAL_PLAYBACK);

const playhead = { seconds: 0 };
let tween: gsap.core.Tween | null = null;

function createTween(duration: number) {
  tween?.kill();
  playhead.seconds = 0;
  tween = gsap.fromTo(
    playhead,
    { seconds: 0 },
    {
      seconds: duration,
      duration,
      ease: 'none',
      paused: true,
      onUpdate: () => sendPlayback({ type: 'tick', seconds: playhead.seconds }),
    },
  );
}

export function sendPlayback(event: PlaybackEvent) {
  const next = reducePlayback(usePlaybackStore.getState(), event);
  usePlaybackStore.setState(next);
  if (event.type === 'load') createTween(event.duration);
  if (event.type === 'tick' || !tween) return;
  tween.timeScale(next.speed);
  tween.seek(next.seconds);
  if (next.status === 'playing') tween.play();
  else tween.pause();
}

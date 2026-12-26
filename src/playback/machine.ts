export const SPEEDS = [1, 2, 4, 8, 16] as const;
export type Speed = (typeof SPEEDS)[number];

export type PlaybackState = {
  status: 'empty' | 'paused' | 'playing' | 'ended';
  /** Playhead position in schedule seconds. */
  seconds: number;
  duration: number;
  speed: Speed;
};

export type PlaybackEvent =
  | { type: 'load'; duration: number }
  | { type: 'play' }
  | { type: 'pause' }
  | { type: 'toggle' }
  | { type: 'restart' }
  | { type: 'seek'; seconds: number }
  | { type: 'speed'; speed: Speed }
  | { type: 'tick'; seconds: number };

export const INITIAL_PLAYBACK: PlaybackState = {
  status: 'empty',
  seconds: 0,
  duration: 0,
  speed: 1,
};

export function reducePlayback(state: PlaybackState, event: PlaybackEvent): PlaybackState {
  if (event.type === 'load') {
    const status = event.duration > 0 ? 'paused' : 'empty';
    return { ...state, status, seconds: 0, duration: event.duration };
  }
  if (event.type === 'speed') return { ...state, speed: event.speed };
  if (state.status === 'empty') return state;

  switch (event.type) {
    case 'play':
      return { ...state, status: 'playing', seconds: state.status === 'ended' ? 0 : state.seconds };
    case 'pause':
      return state.status === 'playing' ? { ...state, status: 'paused' } : state;
    case 'toggle':
      return reducePlayback(state, { type: state.status === 'playing' ? 'pause' : 'play' });
    case 'restart':
      return { ...state, status: 'playing', seconds: 0 };
    case 'tick':
      if (state.status !== 'playing') return state;
      return event.seconds >= state.duration
        ? { ...state, status: 'ended', seconds: state.duration }
        : { ...state, seconds: event.seconds };
    case 'seek': {
      const seconds = Math.min(state.duration, Math.max(0, event.seconds));
      if (seconds === state.duration) return { ...state, status: 'ended', seconds };
      return { ...state, status: state.status === 'ended' ? 'paused' : state.status, seconds };
    }
  }
}

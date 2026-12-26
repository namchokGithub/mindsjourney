import { expect, it } from 'vitest';
import { type PlaybackEvent, INITIAL_PLAYBACK, reducePlayback } from './machine';

const run = (...events: PlaybackEvent[]) => events.reduce(reducePlayback, INITIAL_PLAYBACK);
const load: PlaybackEvent = { type: 'load', duration: 10 };

it('does nothing without data', () => {
  expect(run({ type: 'play' }).status).toBe('empty');
  expect(run({ type: 'load', duration: 0 }, { type: 'toggle' }).status).toBe('empty');
});

it('plays, pauses and ends', () => {
  expect(run(load, { type: 'toggle' }, { type: 'tick', seconds: 4 })).toMatchObject({
    status: 'playing',
    seconds: 4,
  });
  expect(
    run(load, { type: 'play' }, { type: 'toggle' }, { type: 'tick', seconds: 4 }),
  ).toMatchObject({ status: 'paused', seconds: 0 });
  expect(run(load, { type: 'play' }, { type: 'tick', seconds: 10 })).toMatchObject({
    status: 'ended',
    seconds: 10,
  });
});

it('keeps playing after a seek and clamps the position', () => {
  expect(run(load, { type: 'play' }, { type: 'seek', seconds: 5 })).toMatchObject({
    status: 'playing',
    seconds: 5,
  });
  expect(run(load, { type: 'seek', seconds: -5 })).toMatchObject({ status: 'paused', seconds: 0 });
});

it('starts again from the end, and pauses after a seek back', () => {
  const ended = [load, { type: 'seek', seconds: 99 }] as const;
  expect(run(...ended).status).toBe('ended');
  expect(run(...ended, { type: 'play' })).toMatchObject({ status: 'playing', seconds: 0 });
  expect(run(...ended, { type: 'seek', seconds: 3 })).toMatchObject({
    status: 'paused',
    seconds: 3,
  });
});

it('resets the position but keeps the speed when the range changes', () => {
  const state = run(
    load,
    { type: 'speed', speed: 8 },
    { type: 'play' },
    { type: 'tick', seconds: 4 },
    { type: 'load', duration: 20 },
  );
  expect(state).toEqual({ status: 'paused', seconds: 0, duration: 20, speed: 8 });
});

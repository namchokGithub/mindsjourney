import { Pause, Play, RotateCcw } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { copy } from '@/copy';
import { MODE_COLORS } from '@/globe/palette';
import { SPEEDS, type Speed } from '@/playback/machine';
import { sendPlayback, usePlaybackStore } from '@/playback/store';
import { itemAt, toTimelineTime } from '@/timeline/build-schedule';
import type { JourneyView } from '@/view/types';
import { formatMoment } from './format';

const TEXT_INTERVAL_MS = 100;

/** Paints each trip in the color of its transport mode, so the track shows what comes next. */
function paintTrack(canvas: HTMLCanvasElement, view: JourneyView) {
  const width = Math.max(1, Math.round(canvas.clientWidth * devicePixelRatio));
  canvas.width = width;
  canvas.height = 1;
  const context = canvas.getContext('2d')!;
  const { seconds } = view.schedule;
  const total = seconds[seconds.length - 1];
  view.items.forEach((item, i) => {
    if (!item.mode) return;
    context.fillStyle = MODE_COLORS[item.mode];
    context.fillRect(
      (seconds[i] / total) * width,
      0,
      ((seconds[i + 1] - seconds[i]) / total) * width,
      1,
    );
  });
}

function Scrubber({ view }: { view: JourneyView }) {
  const input = useRef<HTMLInputElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const text = useRef<HTMLTimeElement>(null);
  const duration = usePlaybackStore((state) => state.duration);

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const observer = new ResizeObserver(() => paintTrack(element, view));
    observer.observe(element);
    return () => observer.disconnect();
  }, [view]);

  useEffect(() => {
    let writtenAt = 0;
    let pending = 0;
    const writeText = () => {
      pending = 0;
      writtenAt = performance.now();
      const { seconds } = usePlaybackStore.getState();
      const item = view.items[itemAt(view.schedule, seconds)];
      if (!item || !text.current || !input.current) return;
      const moment = formatMoment(toTimelineTime(view.schedule, seconds), item.utcOffsetMinutes);
      text.current.textContent = moment;
      input.current.setAttribute('aria-valuetext', moment);
    };
    const update = () => {
      const { seconds, duration } = usePlaybackStore.getState();
      if (input.current) {
        input.current.value = String(seconds);
        input.current.style.setProperty(
          '--played',
          `${duration ? (seconds / duration) * 100 : 0}%`,
        );
      }
      if (pending) return;
      const wait = TEXT_INTERVAL_MS - (performance.now() - writtenAt);
      if (wait <= 0) writeText();
      else pending = window.setTimeout(writeText, wait);
    };
    update();
    const stop = usePlaybackStore.subscribe(update);
    return () => {
      stop();
      window.clearTimeout(pending);
    };
  }, [view, duration]);

  return (
    <div className="order-last flex min-w-0 basis-full flex-col gap-1.5 sm:order-none sm:flex-1 sm:basis-0">
      <time ref={text} className="text-sm tabular-nums" />
      <div className="relative h-5">
        <canvas
          ref={canvas}
          aria-hidden
          className="absolute inset-x-0 top-1.5 h-2 w-full rounded-full bg-white/10"
        />
        <input
          ref={input}
          type="range"
          min={0}
          max={duration}
          step="any"
          defaultValue={0}
          aria-label={copy.player.position}
          className="scrubber absolute inset-0 w-full"
          onInput={(event) =>
            sendPlayback({ type: 'seek', seconds: Number(event.currentTarget.value) })
          }
        />
      </div>
    </div>
  );
}

export function Player({ view }: { view: JourneyView }) {
  const status = usePlaybackStore((state) => state.status);
  const speed = usePlaybackStore((state) => state.speed);
  const isPlaying = status === 'playing';

  if (view.items.length === 0) {
    return <div className="panel px-4 py-5 text-sm">{copy.player.noData}</div>;
  }
  return (
    <div className="panel flex flex-wrap items-center gap-x-2 gap-y-2 px-3 py-3 sm:flex-nowrap sm:gap-x-3 sm:px-4">
      <Button
        size="icon-lg"
        className="rounded-full"
        aria-label={isPlaying ? copy.player.pause : copy.player.play}
        onClick={() => sendPlayback({ type: 'toggle' })}
      >
        {isPlaying ? <Pause className="fill-current" /> : <Play className="fill-current" />}
      </Button>
      <Button
        size="icon-lg"
        variant="ghost"
        aria-label={copy.player.restart}
        onClick={() => sendPlayback({ type: 'restart' })}
      >
        <RotateCcw />
      </Button>
      <Scrubber view={view} />
      <Select
        value={String(speed)}
        onValueChange={(value) => sendPlayback({ type: 'speed', speed: Number(value) as Speed })}
      >
        <SelectTrigger aria-label={copy.player.speed} className="ml-auto tabular-nums">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {SPEEDS.map((value) => (
            <SelectItem key={value} value={String(value)}>
              {value}x
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

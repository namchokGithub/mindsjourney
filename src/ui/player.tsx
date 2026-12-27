import { CalendarSearch, Pause, Play, RotateCcw } from 'lucide-react';
import { type PointerEvent, useEffect, useRef, useState } from 'react';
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
import { setPreview } from '@/playback/preview-store';
import { sendPlayback, usePlaybackStore } from '@/playback/store';
import { itemAt, toTimelineTime } from '@/timeline/build-schedule';
import { pickItem } from '@/view/pick-item';
import type { JourneyView, NameablePlace } from '@/view/types';
import { formatMoment } from './format';
import { Hint } from './hint';
import { PeriodChart } from './period-chart';
import { PreviewCard } from './preview-card';
import { seekTo } from './seek';

const TEXT_INTERVAL_MS = 100;
/** Half the width of the thumb. Its center stops this far from both ends of the input. */
const THUMB_RADIUS = 8;
const VISIT_REACH_PIXELS = 4;
const KEYBOARD_PREVIEW_MS = 2500;

/** Paints each trip in the color of its transport mode, so the track shows what comes next. */
function paintTrack(canvas: HTMLCanvasElement, view: JourneyView) {
  const width = Math.max(1, Math.round(canvas.clientWidth * devicePixelRatio));
  canvas.width = width;
  canvas.height = 1;
  const context = canvas.getContext('2d')!;
  const { seconds } = view.schedule;
  const total = seconds[seconds.length - 1];
  view.items.forEach((item, i) => {
    if (item.kind !== 'leg') return;
    context.fillStyle = MODE_COLORS[item.mode];
    context.fillRect(
      (seconds[i] / total) * width,
      0,
      ((seconds[i + 1] - seconds[i]) / total) * width,
      1,
    );
  });
}

type PlayerProps = { view: JourneyView; nameOf: (place: NameablePlace) => string };
type Preview = { view: JourneyView; index: number; seconds: number };

function Scrubber({ view, nameOf }: PlayerProps) {
  const input = useRef<HTMLInputElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const text = useRef<HTMLTimeElement>(null);
  const duration = usePlaybackStore((state) => state.duration);

  const [preview, setPreviewItem] = useState<Preview | null>(null);
  const pointer = useRef<'mouse' | 'touch' | null>(null);
  const hideTimer = useRef(0);

  const hidePreview = () => {
    window.clearTimeout(hideTimer.current);
    setPreviewItem(null);
    setPreview(null);
  };
  const showPreview = (seconds: number, reach: number) => {
    window.clearTimeout(hideTimer.current);
    const picked = pickItem(view, seconds, reach);
    setPreviewItem(picked && { view, ...picked });
    setPreview(picked && picked.seconds);
  };
  const handlePointerMove = (event: PointerEvent<HTMLInputElement>) => {
    // A finger moves the playhead, so the input event shows the preview.
    if (event.pointerType === 'touch') return;
    pointer.current = 'mouse';
    const box = event.currentTarget.getBoundingClientRect();
    const secondsPerPixel = duration / (box.width - 2 * THUMB_RADIUS);
    const seconds = (event.clientX - box.left - THUMB_RADIUS) * secondsPerPixel;
    showPreview(Math.min(duration, Math.max(0, seconds)), VISIT_REACH_PIXELS * secondsPerPixel);
  };
  const handleInput = (seconds: number) => {
    if (pointer.current === 'mouse') {
      // Go to the visit that the preview shows, not to the edge of the trip beside it.
      const width = input.current!.clientWidth - 2 * THUMB_RADIUS;
      const picked = pickItem(view, seconds, (VISIT_REACH_PIXELS * duration) / width);
      seekTo(picked?.seconds ?? seconds);
      return;
    }
    seekTo(seconds);
    showPreview(seconds, 0);
    if (!pointer.current) hideTimer.current = window.setTimeout(hidePreview, KEYBOARD_PREVIEW_MS);
  };
  const handlePointerEnd = () => {
    pointer.current = null;
    hidePreview();
  };

  useEffect(
    () => () => {
      window.clearTimeout(hideTimer.current);
      setPreview(null);
    },
    [view],
  );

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
      <div className="relative h-5 pointer-coarse:-my-3 pointer-coarse:h-11">
        <canvas
          ref={canvas}
          aria-hidden
          className="absolute top-1/2 left-2 h-2 -translate-y-1/2 w-[calc(100%-1rem)] rounded-full bg-white/10"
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
          onInput={(event) => handleInput(Number(event.currentTarget.value))}
          onPointerDown={(event) => {
            if (event.pointerType === 'touch') pointer.current = 'touch';
          }}
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          onBlur={hidePreview}
        />
        {preview?.view === view && (
          <div
            aria-hidden
            className="panel pointer-events-none absolute bottom-full mb-24 flex w-64 -translate-x-1/2 flex-col gap-0.5 bg-card px-3 py-2 text-xs text-balance sm:mb-11"
            style={{
              left: `clamp(8rem, ${THUMB_RADIUS}px + (100% - ${2 * THUMB_RADIUS}px) * ${preview.seconds / duration}, 100% - 8rem)`,
            }}
          >
            <PreviewCard {...preview} nameOf={nameOf} />
          </div>
        )}
      </div>
    </div>
  );
}

export function Player({ view, nameOf }: PlayerProps) {
  const status = usePlaybackStore((state) => state.status);
  const speed = usePlaybackStore((state) => state.speed);
  const isPlaying = status === 'playing';
  const [isChartOpen, setIsChartOpen] = useState(false);
  const { fromDay, toDay } = view.range;

  if (view.items.length === 0) {
    return <div className="panel shrink-0 px-4 py-5 text-sm">{copy.player.noData}</div>;
  }
  return (
    <div className="panel flex shrink-0 flex-wrap items-center gap-x-2 gap-y-2 px-3 py-3 sm:gap-x-3 sm:px-4">
      {/* A new date range starts with all of its periods again. */}
      {isChartOpen && <PeriodChart key={`${fromDay}-${toDay}`} view={view} />}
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
      <Scrubber view={view} nameOf={nameOf} />
      <Hint text={copy.periods.open}>
        <Button
          size="icon-lg"
          variant="ghost"
          className="ml-auto"
          aria-expanded={isChartOpen}
          aria-label={copy.periods.open}
          onClick={() => setIsChartOpen(!isChartOpen)}
        >
          <CalendarSearch />
        </Button>
      </Hint>
      <Select
        value={String(speed)}
        onValueChange={(value) => sendPlayback({ type: 'speed', speed: Number(value) as Speed })}
      >
        <SelectTrigger aria-label={copy.player.speed} className="tabular-nums">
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

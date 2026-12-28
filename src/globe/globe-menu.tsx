import { Copy } from 'lucide-react';
import { ContextMenu } from 'radix-ui';
import { type PointerEvent, type ReactNode, type SyntheticEvent, useEffect, useState } from 'react';
import { copy } from '@/copy';
import type { LatLng } from '@/domain/types';

const NOTE_MS = 1800;

/** Latitude first, as map search boxes read it. Six decimals are about 10 cm. */
const formatLatLng = ({ lat, lng }: LatLng) => `${lat.toFixed(6)}, ${lng.toFixed(6)}`;

type Point = { x: number; y: number; at: LatLng | null };

/** The menu of a right click or a long press on the globe. Next to the globe nothing opens. */
export function GlobeMenu({
  locate,
  onOpenChange,
  children,
}: {
  /** The place on the ground under a pixel of the globe, or null next to it. */
  locate: (x: number, y: number) => LatLng | null;
  onOpenChange: (isOpen: boolean) => void;
  children: ReactNode;
}) {
  const [point, setPoint] = useState<Point | null>(null);
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    if (!note) return;
    const timer = window.setTimeout(() => setNote(null), NOTE_MS);
    return () => window.clearTimeout(timer);
  }, [note]);

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const [x, y] = [event.clientX - box.left, event.clientY - box.top];
    const isLeft = event.button === 0 && !event.ctrlKey && event.pointerType === 'mouse';
    if (!isLeft) setPoint({ x, y, at: locate(x, y) });
  };
  const text = point?.at ? formatLatLng(point.at) : '';
  const copyText = () =>
    // Safari has no clipboard on a page without https.
    Promise.resolve(navigator.clipboard?.writeText(text) ?? Promise.reject(new Error())).then(
      () => setNote(copy.map.menu.copied),
      () => setNote(copy.map.menu.copyFailed(text)),
    );

  return (
    <>
      <ContextMenu.Root onOpenChange={onOpenChange}>
        <ContextMenu.Trigger asChild>
          <div
            className="absolute inset-0"
            onPointerDown={handlePointerDown}
            // Keeps the menu of the browser away too.
            onContextMenu={(event: SyntheticEvent) => !point?.at && event.preventDefault()}
          >
            {children}
          </div>
        </ContextMenu.Trigger>
        <ContextMenu.Portal>
          <ContextMenu.Content
            collisionPadding={8}
            aria-label={copy.map.menu.title}
            className="z-50 min-w-52 rounded-lg bg-popover p-1 text-sm text-popover-foreground shadow-md ring-1 ring-foreground/10 outline-hidden animate-in fade-in-0 zoom-in-95 motion-reduce:animate-none"
          >
            <ContextMenu.Item
              onSelect={() => void copyText()}
              className="flex cursor-pointer items-center gap-3 rounded-md px-2.5 py-2 outline-none data-highlighted:bg-white/8 pointer-coarse:min-h-11"
            >
              <Copy aria-hidden className="size-4 shrink-0 text-muted-foreground" />
              <span>
                <span className="block">{copy.map.menu.copy}</span>
                <span className="block text-xs text-muted-foreground tabular-nums">{text}</span>
              </span>
            </ContextMenu.Item>
          </ContextMenu.Content>
        </ContextMenu.Portal>
      </ContextMenu.Root>
      <div
        role="status"
        className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-[calc(100%+0.75rem)]"
        style={{ left: point?.x, top: point?.y }}
      >
        {note && (
          <p className="panel animate-in px-2.5 py-1.5 text-xs whitespace-nowrap fade-in-0 motion-reduce:animate-none">
            {note}
          </p>
        )}
      </div>
    </>
  );
}

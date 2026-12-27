import { Tooltip } from 'radix-ui';
import type { ReactElement } from 'react';

const DELAY_MS = 400;

/** Names an icon button on hover and on keyboard focus. The button still needs its own label. */
export function Hint({ text, children }: { text: string; children: ReactElement }) {
  return (
    <Tooltip.Provider delayDuration={DELAY_MS}>
      <Tooltip.Root>
        <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Content
            sideOffset={6}
            collisionPadding={8}
            className="z-50 rounded-md bg-popover px-2 py-1 text-xs text-popover-foreground shadow-md ring-1 ring-foreground/10 animate-in fade-in-0 motion-reduce:animate-none"
          >
            {text}
          </Tooltip.Content>
        </Tooltip.Portal>
      </Tooltip.Root>
    </Tooltip.Provider>
  );
}

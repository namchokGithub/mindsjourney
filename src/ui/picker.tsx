import { ToggleGroup } from 'radix-ui';
import type { CSSProperties, ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** A row of buttons that look like one switch. */
export const SEGMENTS = 'grid gap-0.5 rounded-lg bg-background/60 p-0.5 ring-1 ring-border';
export const SEGMENT =
  'flex min-h-11 flex-col items-center justify-center gap-1 rounded-md text-muted-foreground transition-colors hover:text-foreground data-[state=on]:bg-secondary data-[state=on]:font-medium data-[state=on]:text-foreground';

/** A choice with a picture above its name. */
export const TILE =
  'group flex min-w-0 flex-col gap-1.5 rounded-lg p-1 text-center text-muted-foreground transition-colors hover:text-foreground data-[state=on]:font-medium data-[state=on]:text-foreground';
export const TILE_PICTURE =
  'relative block overflow-hidden rounded-md bg-background ring-1 ring-white/15 transition-shadow group-hover:ring-white/40 group-data-[state=on]:ring-2 group-data-[state=on]:ring-ring';

/**
 * One choice out of a few. The arrow keys only move the focus, because a choice can start a large
 * download.
 */
export function Picker<Name extends string>({
  title,
  names,
  current,
  onChoose,
  className,
  itemClassName,
  labelOf,
  styleOf,
  children,
}: {
  title: string;
  names: readonly Name[];
  current: Name;
  onChoose: (name: Name) => void;
  className?: string;
  itemClassName: string;
  /** For choices that show no text. */
  labelOf?: (name: Name) => string;
  styleOf?: (name: Name) => CSSProperties;
  children?: (name: Name) => ReactNode;
}) {
  return (
    <ToggleGroup.Root
      type="single"
      aria-label={title}
      value={current}
      // Empty when the user clicks the current choice again.
      onValueChange={(name) => name && onChoose(name as Name)}
      className={className}
    >
      {names.map((name) => (
        <ToggleGroup.Item
          key={name}
          value={name}
          aria-label={labelOf?.(name)}
          style={styleOf?.(name)}
          className={cn(
            'cursor-pointer text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring',
            itemClassName,
          )}
        >
          {children?.(name)}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}

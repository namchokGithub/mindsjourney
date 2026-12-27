import { ToggleGroup } from 'radix-ui';
import type { CSSProperties, ReactNode } from 'react';
import { cn } from '@/lib/utils';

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

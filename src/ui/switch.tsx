import { type ReactNode, useId } from 'react';
import { cn } from '@/lib/utils';

export function Switch({
  text,
  extra,
  isOn,
  onChange,
}: {
  text: { name: string; hint: string };
  /** Next to the switch. */
  extra?: ReactNode;
  isOn: boolean;
  onChange: (isOn: boolean) => void;
}) {
  const id = useId();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={isOn}
      aria-label={text.name}
      aria-describedby={`${id}-hint ${id}-extra`}
      onClick={() => onChange(!isOn)}
      className="row-button mx-0 flex w-full items-center gap-3 text-left"
    >
      <span className="flex-1">
        <span className="block font-medium">{text.name}</span>
        <span id={`${id}-hint`} className="block text-xs text-muted-foreground">
          {text.hint}
        </span>
      </span>
      {extra && <span id={`${id}-extra`}>{extra}</span>}
      <span
        aria-hidden
        className={cn(
          'flex h-5 w-9 shrink-0 rounded-full p-0.5 transition-colors',
          isOn ? 'bg-ring' : 'bg-white/15',
        )}
      >
        <span
          className={cn(
            'size-4 rounded-full bg-foreground transition-transform motion-reduce:transition-none',
            isOn && 'translate-x-4',
          )}
        />
      </span>
    </button>
  );
}

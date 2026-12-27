import { cn } from '@/lib/utils';

export function Switch({
  text,
  isOn,
  onChange,
}: {
  text: { name: string; hint: string };
  isOn: boolean;
  onChange: (isOn: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={isOn}
      aria-label={text.name}
      onClick={() => onChange(!isOn)}
      className="row-button mx-0 flex w-full items-center gap-3 text-left"
    >
      <span className="flex-1">
        <span className="block font-medium">{text.name}</span>
        <span className="block text-xs text-muted-foreground">{text.hint}</span>
      </span>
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

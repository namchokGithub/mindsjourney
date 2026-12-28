import { RadioGroup } from 'radix-ui';
import type { ReactNode } from 'react';

/** One choice of a `RadioGroup.Root`, as a card with a name and a line below it. */
export function RadioOption({
  value,
  name,
  hint,
  badge,
}: {
  value: string;
  name: string;
  hint: ReactNode;
  badge?: ReactNode;
}) {
  return (
    <RadioGroup.Item
      value={value}
      className="flex w-full cursor-pointer items-start gap-3 rounded-lg border border-border p-3 text-left outline-none hover:bg-white/5 focus-visible:ring-2 focus-visible:ring-ring data-[state=checked]:border-ring data-[state=checked]:bg-ring/10"
    >
      <span
        aria-hidden
        className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border border-muted-foreground"
      >
        <RadioGroup.Indicator className="size-2 rounded-full bg-ring" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 font-medium wrap-anywhere">
          {name}
          {badge}
        </span>
        <span className="mt-0.5 block text-muted-foreground">{hint}</span>
      </span>
    </RadioGroup.Item>
  );
}

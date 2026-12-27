import { useId } from 'react';
import { Input } from '@/components/ui/input';
import { dayToIso, isoToDay } from '@/domain/time';

export function DayInput({
  label,
  day,
  min,
  max,
  onChange,
}: {
  label: string;
  day: number;
  min: number;
  max: number;
  onChange: (day: number) => void;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </label>
      <Input
        key={day}
        id={id}
        type="date"
        defaultValue={dayToIso(day)}
        min={dayToIso(min)}
        max={dayToIso(max)}
        onChange={(event) => {
          const next = isoToDay(event.target.value);
          // A year that is still being typed is outside the range.
          if (next !== null && next >= min && next <= max) onChange(next);
        }}
      />
    </div>
  );
}

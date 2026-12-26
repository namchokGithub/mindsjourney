import { X } from 'lucide-react';
import { type FormEvent, useId } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { copy } from '@/copy';
import { database } from '@/storage/database';
import { setPlaceLabel } from '@/storage/repository';
import { selectPlace } from '@/view/store';
import type { PlaceSummary } from '@/view/types';
import { formatTime } from './format';

export function PlaceCard({
  place,
  name,
  label,
}: {
  place: PlaceSummary;
  name: string;
  label: string;
}) {
  const id = useId();
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = new FormData(event.currentTarget).get('label');
    await setPlaceLabel(database, place.placeKey, String(value ?? ''));
    selectPlace(null);
  };
  return (
    <section
      aria-label={name}
      className="panel absolute bottom-4 left-0 w-64 -translate-x-1/2 p-3 text-sm"
      onKeyDown={(event) => event.key === 'Escape' && selectPlace(null)}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="truncate font-medium">{name}</h2>
          <p className="text-xs text-muted-foreground">
            {copy.place.visits(place.visits)}, {formatTime(place.milliseconds)}
          </p>
        </div>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={copy.place.close}
          onClick={() => selectPlace(null)}
        >
          <X />
        </Button>
      </div>
      <form className="mt-2 flex flex-col gap-2" onSubmit={(event) => void save(event)}>
        <label htmlFor={id} className="text-xs text-muted-foreground">
          {copy.place.rename}
        </label>
        <Input
          id={id}
          name="label"
          defaultValue={label}
          maxLength={80}
          placeholder={copy.place.placeholder}
        />
        <Button type="submit" size="sm" variant="secondary">
          {copy.place.save}
        </Button>
      </form>
    </section>
  );
}

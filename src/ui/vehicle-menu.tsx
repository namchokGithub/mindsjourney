import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { copy } from '@/copy';
import { MODE_ICONS } from '@/globe/mode-icons';
import { VEHICLE_STYLE_NAMES, setVehicleStyle, useVehicleStyleStore } from '@/globe/vehicle-styles';
import { Picker, TILE, TILE_PICTURE } from './picker';
import { VehiclePicture } from './vehicle-picture';

const VehicleIcon = MODE_ICONS.car;

/** What moves along the route. It stays open, so that the user can try the styles during playback. */
export function VehicleMenu() {
  const current = useVehicleStyleStore((state) => state.name);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button size="icon-sm" variant="ghost" aria-label={copy.vehicle.label}>
          <VehicleIcon />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="start"
        collisionPadding={12}
        aria-label={copy.vehicle.label}
        className="w-80 max-w-[calc(100vw-1.5rem)] gap-2 p-3"
      >
        <h2 className="font-medium">{copy.vehicle.title}</h2>
        <Picker
          title={copy.vehicle.label}
          names={VEHICLE_STYLE_NAMES}
          current={current}
          onChoose={setVehicleStyle}
          className="-mx-1 grid grid-cols-3"
          itemClassName={TILE}
        >
          {(name) => (
            <>
              <span className={TILE_PICTURE}>
                <VehiclePicture style={name} />
              </span>
              {copy.vehicle.styles[name].name}
            </>
          )}
        </Picker>
        <p className="text-xs text-muted-foreground">
          {copy.vehicle.styles[current].hint}. {copy.vehicle.when}
        </p>
      </PopoverContent>
    </Popover>
  );
}

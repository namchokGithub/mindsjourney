import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { copy } from '@/copy';
import { TRANSPORT_MODES } from '@/domain/types';
import { MODE_ICONS } from '@/globe/mode-icons';
import { requestModelPictures } from '@/globe/model-pictures';
import { VEHICLE_STYLE_NAMES, setVehicleStyle, useVehicleStyleStore } from '@/globe/vehicle-styles';
import { ModeIcon } from './mode-icon';
import { Picker, TILE, TILE_PICTURE } from './picker';
import { VehiclePicture } from './vehicle-picture';

const VehicleIcon = MODE_ICONS.car;

/** What moves along the route. It stays open, so that the user can try the styles during playback. */
export function VehicleMenu() {
  const current = useVehicleStyleStore((state) => state.name);
  return (
    <Popover onOpenChange={(isOpen) => isOpen && requestModelPictures()}>
      <PopoverTrigger asChild>
        <Button size="icon-sm" variant="ghost" data-tour="map" aria-label={copy.vehicle.label}>
          <VehicleIcon />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="start"
        collisionPadding={12}
        aria-label={copy.vehicle.label}
        className="max-h-(--radix-popover-content-available-height) w-80 max-w-[calc(100vw-1.5rem)] gap-2 overflow-y-auto p-3"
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
        <p className="text-xs text-muted-foreground">{copy.vehicle.styles[current].hint}</p>
        {current === 'model' && (
          <ul className="grid grid-cols-4 gap-y-2">
            {TRANSPORT_MODES.map((mode) => (
              <li
                key={mode}
                className="flex flex-col items-center gap-1 text-center text-xs text-muted-foreground"
              >
                <span className="grid size-10 place-items-center">
                  <ModeIcon mode={mode} className="size-6" />
                </span>
                {copy.modes[mode]}
              </li>
            ))}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}

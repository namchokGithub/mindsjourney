import { useEffect } from 'react';
import type { TransportMode } from '@/domain/types';
import { MODE_ICONS } from '@/globe/mode-icons';
import { requestModelPictures, useModelPictures } from '@/globe/model-pictures';
import { MODE_COLORS } from '@/globe/palette';
import { useVehicleStyleStore } from '@/globe/vehicle-styles';
import { cn } from '@/lib/utils';

/**
 * The sign of a transport mode: its icon, or its model when the user chose the 3D models. The text
 * next to it names the mode.
 */
export function ModeIcon({
  mode,
  isMuted = false,
  className,
}: {
  mode: TransportMode;
  isMuted?: boolean;
  className?: string;
}) {
  const isModel = useVehicleStyleStore((state) => state.name === 'model');
  const picture = useModelPictures((state) => state[mode]);
  useEffect(() => {
    if (isModel) requestModelPictures();
  }, [isModel]);

  if (isModel && picture)
    // Larger than the icon in the same space, because a model has finer details.
    return <img src={picture} alt="" className={cn('shrink-0 scale-165', className)} />;
  const Icon = MODE_ICONS[mode];
  return (
    <Icon
      aria-hidden
      className={cn('shrink-0', className)}
      style={{ color: isMuted ? undefined : MODE_COLORS[mode] }}
    />
  );
}

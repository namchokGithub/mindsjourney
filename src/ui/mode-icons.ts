import {
  Bike,
  Bus,
  Car,
  CircleDashed,
  Footprints,
  type LucideIcon,
  Motorbike,
  PersonStanding,
  Plane,
  Ship,
  TrainFront,
  TrainFrontTunnel,
  TramFront,
} from 'lucide-react';
import type { TransportMode } from '@/domain/types';

export const MODE_ICONS: Record<TransportMode, LucideIcon> = {
  walking: Footprints,
  running: PersonStanding,
  cycling: Bike,
  motorcycle: Motorbike,
  car: Car,
  bus: Bus,
  train: TrainFront,
  subway: TrainFrontTunnel,
  tram: TramFront,
  ferry: Ship,
  flight: Plane,
  other: CircleDashed,
};

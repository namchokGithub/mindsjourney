import {
  BedDouble,
  Building2,
  Bus,
  Camera,
  Coffee,
  Fuel,
  GraduationCap,
  Hospital,
  Landmark,
  type LucideIcon,
  Mountain,
  Pill,
  Plane,
  School,
  Ship,
  ShoppingBag,
  ShoppingBasket,
  Store,
  TrainFront,
  Trees,
  Utensils,
  Waves,
} from 'lucide-react';
import type { PoiKind } from './poi-cells';

const ICONS: Record<PoiKind, LucideIcon> = {
  airport: Plane,
  station: TrainFront,
  bus: Bus,
  pier: Ship,
  sight: Camera,
  temple: Landmark,
  water: Waves,
  peak: Mountain,
  park: Trees,
  mall: ShoppingBag,
  market: Store,
  hospital: Hospital,
  university: GraduationCap,
  school: School,
  office: Building2,
  fuel: Fuel,
  hotel: BedDouble,
  cafe: Coffee,
  food: Utensils,
  shop: ShoppingBasket,
  pharmacy: Pill,
};

/** One copy of each icon, which the names on the globe refer to. */
export function PoiSymbols() {
  return (
    <svg aria-hidden className="absolute size-0">
      {Object.entries(ICONS).map(([kind, Icon]) => (
        <symbol key={kind} id={`poi-${kind}`} viewBox="0 0 24 24">
          <Icon />
        </symbol>
      ))}
    </svg>
  );
}

import type { ReactNode } from 'react';
import { useModelPictures } from '@/globe/model-pictures';
import { MODE_ICONS } from '@/globe/mode-icons';
import { MODE_COLORS } from '@/globe/palette';
import type { VehicleStyleName } from '@/globe/vehicle-styles';

const CAR = MODE_COLORS.car;
const CarIcon = MODE_ICONS.car;

const PICTURES: Record<VehicleStyleName, ReactNode> = {
  dot: (
    <>
      <circle cx={40} cy={22} r={9} fill="#fff" opacity={0.25} />
      <circle cx={40} cy={22} r={4} fill="#fff" />
    </>
  ),
  icon: (
    <>
      <path d="M55 22 48.500 17.500v9z" fill={CAR} />
      <circle cx={40} cy={22} r={10} fill={CAR} />
      <CarIcon x={33.5} y={15.5} width={13} height={13} color="#04070f" />
    </>
  ),
  model: (
    <g strokeLinejoin="round">
      <path d="M25 22 38 28.500V34L25 27.500z" fill="#2f7ba3" />
      <path d="M38 28.500 57 20.500V26L38 34z" fill="#3f9ccd" />
      <path d="M25 22 44 14.500 57 20.500 38 28.500z" fill="#8bd9ff" />
      <path d="M29.500 20.500 33 15 41 19 39.500 25.500z" fill="#16233a" />
      <path d="M39.500 25.500 41 19 50 15 51.500 20.500z" fill="#2c4063" />
      <path d="M33 15 42 11.500 50 15 41 19z" fill="#a5e2ff" />
      <ellipse cx={43} cy={32} rx={2.6} ry={3.3} fill="#2b3242" />
      <ellipse cx={53.5} cy={27.5} rx={2.6} ry={3.3} fill="#2b3242" />
    </g>
  ),
};

/** The same car on the same route in every picture. */
export function VehiclePicture({ style }: { style: VehicleStyleName }) {
  const car = useModelPictures((state) => state.car);
  return (
    <svg aria-hidden viewBox="0 0 80 44" className="block w-full">
      <path d="M4 37 76 7" stroke={CAR} strokeWidth={2} strokeLinecap="round" opacity={0.6} />
      {style === 'model' && car ? (
        <image href={car} x={22} y={4} width={36} height={36} />
      ) : (
        PICTURES[style]
      )}
    </svg>
  );
}

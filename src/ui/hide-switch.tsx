import { copy } from '@/copy';
import { HIDDEN_RADII_KM } from '@/domain/hidden-ground';
import { cn } from '@/lib/utils';
import { setHiddenRadius, setHiding, useViewStore } from '@/view/store';
import { formatRadius } from './format';
import { Picker, SEGMENT, SEGMENTS } from './picker';
import { Switch } from './switch';

const RADIUS_NAMES = HIDDEN_RADII_KM.map(formatRadius);

/** One choice for the map and the Journey Recap. A link hides home and work also when it is off. */
export function HideSwitch() {
  const isHiding = useViewStore((state) => state.isHiding);
  const radius = useViewStore((state) => formatRadius(state.hiddenRadiusKm));
  const isKnown = useViewStore(({ view }) => !view || view.hiddenCircles.length > 0);
  const { name, on, off, unknown } = copy.hide;
  return (
    <div className="flex flex-col gap-1 pb-2">
      <Switch
        text={{ name, hint: !isKnown ? unknown : isHiding ? on(radius) : off }}
        isOn={isHiding}
        onChange={setHiding}
      />
      {isHiding && isKnown && (
        <Picker
          title={copy.hide.radius}
          names={RADIUS_NAMES}
          current={radius}
          onChoose={(name) => setHiddenRadius(HIDDEN_RADII_KM[RADIUS_NAMES.indexOf(name)])}
          className={cn(SEGMENTS, 'grid-cols-5')}
          itemClassName={cn(SEGMENT, 'min-h-8 pointer-coarse:min-h-11')}
        >
          {(name) => name}
        </Picker>
      )}
    </div>
  );
}

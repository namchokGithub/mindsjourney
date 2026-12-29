import { copy } from '@/copy';
import { setHiding, useViewStore } from '@/view/store';
import { Switch } from './switch';

/** One switch for the map and the Journey Recap. A link does not depend on it. */
export function HideSwitch() {
  const isHiding = useViewStore((state) => state.isHiding);
  const isKnown = useViewStore(({ view }) => !view || view.hiddenCenters.length > 0);
  const { name, on, off, unknown } = copy.hide;
  return (
    <Switch
      text={{ name, hint: !isKnown ? unknown : isHiding ? on : off }}
      isOn={isHiding}
      onChange={setHiding}
    />
  );
}

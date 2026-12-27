import { copy } from '@/copy';
import type { TransportMode } from '@/domain/types';
import { MODE_COLORS } from '@/globe/palette';
import { cn } from '@/lib/utils';
import { toggleMode } from '@/view/store';
import { Hint } from './hint';
import { MODE_ICONS } from './mode-icons';

/** The transport legend for small windows, where the summary is closed most of the time. */
export function ModeStrip({
  modes,
  hiddenModes,
}: {
  modes: TransportMode[];
  hiddenModes: TransportMode[];
}) {
  return (
    <div
      role="group"
      aria-label={copy.stats.transport}
      className="panel flex w-fit max-w-full flex-wrap p-1"
    >
      {modes.map((mode) => {
        const Icon = MODE_ICONS[mode];
        const isShown = !hiddenModes.includes(mode);
        return (
          <Hint key={mode} text={copy.modes[mode]}>
            <button
              type="button"
              aria-pressed={isShown}
              aria-label={copy.stats.showMode(copy.modes[mode])}
              onClick={() => toggleMode(mode)}
              className="relative grid size-9 shrink-0 cursor-pointer place-items-center rounded-lg outline-none hover:bg-white/5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset pointer-coarse:size-11"
            >
              <Icon
                aria-hidden
                className={cn('size-4.5', !isShown && 'opacity-45')}
                style={{ color: isShown ? MODE_COLORS[mode] : undefined }}
              />
              {!isShown && (
                <span
                  aria-hidden
                  className="absolute h-0.5 w-6 -rotate-45 rounded-full bg-foreground"
                />
              )}
            </button>
          </Hint>
        );
      })}
    </div>
  );
}

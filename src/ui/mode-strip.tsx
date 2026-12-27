import { ChevronDown, ListFilter } from 'lucide-react';
import { copy } from '@/copy';
import type { TransportMode } from '@/domain/types';
import { useCameraStore } from '@/globe/camera-store';
import { MODE_COLORS } from '@/globe/palette';
import { createSavedChoice } from '@/globe/saved-choice';
import { cn } from '@/lib/utils';
import { toggleMode } from '@/view/store';
import { Hint } from './hint';
import { MODE_ICONS } from '@/globe/mode-icons';

const { useChoice, choose } = createSavedChoice('mindsjourney.mode-strip', ['open', 'closed']);

/**
 * The transport legend for small windows, where the summary is closed most of the time. It stands
 * above the summary button, close to the thumb. On a phone on its side it lies down.
 */
export function ModeStrip({
  modes,
  hiddenModes,
}: {
  modes: TransportMode[];
  hiddenModes: TransportMode[];
}) {
  const isOpen = useChoice((state) => state.name) === 'open';
  const coveredBottom = useCameraStore((state) => state.covered.bottom);
  const hiddenCount = modes.filter((mode) => hiddenModes.includes(mode)).length;
  return (
    <div
      role="group"
      aria-label={copy.stats.transport}
      // The rest of the height belongs to the top bar and the space around the panels.
      style={{ maxHeight: `calc(100dvh - ${coveredBottom}px - 6.25rem)` }}
      className="panel absolute right-0 bottom-full mb-2 flex max-w-full flex-col p-1 short:flex-row"
    >
      {isOpen && (
        <div className="fade-more flex min-h-0 min-w-0 flex-col overflow-auto overscroll-contain [scrollbar-width:none] short:flex-row">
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
      )}
      <button
        type="button"
        aria-expanded={isOpen}
        aria-label={copy.stats.filter(hiddenCount)}
        onClick={() => choose(isOpen ? 'closed' : 'open')}
        className="relative grid size-9 shrink-0 cursor-pointer place-items-center rounded-lg text-foreground outline-none hover:bg-white/5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset pointer-coarse:size-11"
      >
        {isOpen ? (
          <ChevronDown aria-hidden className="size-4.5 short:-rotate-90" />
        ) : (
          <ListFilter aria-hidden className="size-4.5" />
        )}
        {!isOpen && hiddenCount > 0 && (
          <span
            aria-hidden
            className="absolute top-0.5 right-0.5 grid size-4 place-items-center rounded-full bg-ring text-[0.6875rem] leading-none font-semibold text-background tabular-nums"
          >
            {hiddenCount}
          </span>
        )}
      </button>
    </div>
  );
}

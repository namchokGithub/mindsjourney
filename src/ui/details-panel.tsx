import { ArrowLeft, ChevronDown, ChevronUp, X } from 'lucide-react';
import { type PointerEvent, type ReactNode, type Ref, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { copy } from '@/copy';
import { useCameraStore } from '@/globe/camera-store';

const SWIPE_PIXELS = 24;

type DetailsProps = {
  ref?: Ref<HTMLElement>;
  title: string;
  subtitle: string;
  /** Leaves the place or trip and shows the summary again. */
  onBack?: () => void;
  /** Says where `onBack` goes, if not to the summary. */
  backLabel?: string;
  onEscape: () => void;
  /** Buttons in the heading. */
  actions?: ReactNode;
  children: ReactNode;
};

function Heading({
  title,
  subtitle,
  onBack,
  backLabel = copy.details.back,
  actions,
}: Pick<DetailsProps, 'title' | 'subtitle' | 'onBack' | 'backLabel' | 'actions'>) {
  return (
    <>
      {onBack && (
        <Button size="icon-sm" variant="ghost" aria-label={backLabel} onClick={onBack}>
          <ArrowLeft />
        </Button>
      )}
      <div className="min-w-0 flex-1">
        <h2 className="line-clamp-2 leading-snug font-medium text-balance">{title}</h2>
        <p className="truncate text-xs text-muted-foreground">{subtitle}</p>
      </div>
      {actions}
    </>
  );
}

/** The column at the right side of a wide window. */
export function DetailsColumn({ ref, onEscape, children, ...heading }: DetailsProps) {
  const coveredBottom = useCameraStore((state) => state.covered.bottom);
  return (
    <aside
      ref={ref}
      tabIndex={-1}
      aria-label={heading.title}
      onKeyDown={(event) => event.key === 'Escape' && onEscape()}
      // Ends above the logo that stands on the player.
      style={{ maxHeight: `calc(100dvh - 7.75rem - ${coveredBottom}px)` }}
      className="panel absolute top-20 right-4 z-10 w-72 overflow-y-auto p-4 outline-none"
    >
      <div className="mb-4 flex items-center gap-2 text-sm">
        <Heading {...heading} />
      </div>
      {children}
    </aside>
  );
}

/**
 * The panel above the player on a small window. It does not block the globe. Collapsed, it shows
 * only its heading. Each swipe has a button that does the same.
 */
export function DetailsSheet({
  ref,
  isExpanded,
  onExpandedChange,
  onClose,
  onEscape,
  children,
  ...heading
}: DetailsProps & {
  isExpanded: boolean;
  onExpandedChange: (isExpanded: boolean) => void;
  onClose: () => void;
}) {
  const startY = useRef<number | null>(null);
  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.target instanceof Element && event.target.closest('button')) return;
    startY.current = event.clientY;
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const handlePointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (startY.current === null) return;
    const moved = event.clientY - startY.current;
    startY.current = null;
    if (moved < -SWIPE_PIXELS) onExpandedChange(true);
    else if (moved > SWIPE_PIXELS && isExpanded) onExpandedChange(false);
    else if (moved > SWIPE_PIXELS) onClose();
  };
  return (
    <section
      ref={ref}
      tabIndex={-1}
      aria-label={heading.title}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        // The shortcut of the window would also leave the selected place or trip.
        event.stopPropagation();
        onEscape();
      }}
      className="panel mx-auto flex min-h-17 w-full max-w-lg flex-col animate-in outline-none fade-in-0 slide-in-from-bottom-4 motion-reduce:animate-none"
    >
      <div
        className="relative flex shrink-0 touch-none items-center gap-1 px-3 pt-3 pb-2 text-sm select-none"
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => (startY.current = null)}
      >
        <span
          aria-hidden
          className="absolute top-1.5 left-1/2 h-1 w-9 -translate-x-1/2 rounded-full bg-white/20"
        />
        <Heading {...heading} />
        <Button
          size="icon-sm"
          variant="ghost"
          aria-expanded={isExpanded}
          aria-label={isExpanded ? copy.details.collapse : copy.details.expand}
          onClick={() => onExpandedChange(!isExpanded)}
        >
          {isExpanded ? <ChevronDown /> : <ChevronUp />}
        </Button>
        <Button size="icon-sm" variant="ghost" aria-label={copy.details.close} onClick={onClose}>
          <X />
        </Button>
      </div>
      {isExpanded && (
        <div className="max-h-[38dvh] min-h-0 overflow-y-auto overscroll-contain px-4 pt-1 pb-4">
          {children}
        </div>
      )}
    </section>
  );
}

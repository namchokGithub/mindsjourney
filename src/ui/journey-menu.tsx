import {
  ArrowLeftRight,
  LayoutGrid,
  type LucideIcon,
  Route,
  Share2,
  Telescope,
  Trophy,
} from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { copy } from '@/copy';
import { Hint } from './hint';

export type JourneyTool = 'share' | 'trips' | 'compare' | 'records' | 'progress';

const TOOLS: { name: JourneyTool; icon: LucideIcon; short: string; label: string }[] = [
  { name: 'share', icon: Share2, short: copy.share.open, label: copy.share.open },
  { name: 'trips', icon: Route, short: copy.trips.title, label: copy.trips.open },
  { name: 'compare', icon: ArrowLeftRight, short: copy.compare.title, label: copy.compare.open },
  { name: 'records', icon: Trophy, short: copy.records.title, label: copy.records.title },
  { name: 'progress', icon: Telescope, short: copy.progress.title, label: copy.progress.title },
];

type JourneyMenuProps = {
  /** The tool that the details show. */
  active: JourneyTool | null;
  /** Without routes there is nothing to share. */
  canShare: boolean;
  onOpen: (tool: JourneyTool) => void;
};

/** The tools in a row, from the width of a tablet. A smaller window shows only their icons. */
export function JourneyBar({ active, canShare, onOpen }: JourneyMenuProps) {
  return (
    <div
      role="group"
      data-tour="journey"
      aria-label={copy.journeyMenu}
      className="panel flex p-1 max-md:hidden"
    >
      {TOOLS.map(({ name, icon: Icon, short, label }) => (
        <Hint key={name} text={label}>
          <Button
            size="sm"
            variant="ghost"
            aria-label={label}
            aria-pressed={name === 'share' ? undefined : name === active}
            disabled={name === 'share' && !canShare}
            onClick={() => onOpen(name)}
            className="aria-pressed:bg-white/10"
          >
            <Icon />
            <span className="max-xl:hidden">{short}</span>
          </Button>
        </Hint>
      ))}
    </div>
  );
}

/** The same tools behind one button, for a phone. */
export function JourneyMenu({ canShare, onOpen }: Omit<JourneyMenuProps, 'active'>) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <Button
          size="icon-sm"
          variant="ghost"
          data-tour="journey"
          aria-label={copy.journeyMenu}
          className="shrink-0 md:hidden"
        >
          <LayoutGrid />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-64 gap-0.5 p-1"
        // What opens takes the focus.
        onCloseAutoFocus={(event) =>
          document.activeElement !== document.body && event.preventDefault()
        }
      >
        {TOOLS.map(({ name, icon: Icon, label }) => (
          <Button
            key={name}
            variant="ghost"
            disabled={name === 'share' && !canShare}
            className="justify-start"
            onClick={() => {
              setIsOpen(false);
              onOpen(name);
            }}
          >
            <Icon />
            {label}
          </Button>
        ))}
      </PopoverContent>
    </Popover>
  );
}

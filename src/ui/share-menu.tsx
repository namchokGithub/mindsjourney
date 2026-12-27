import { ChevronDown, FileCode2, ImageDown, Link, type LucideIcon, Share2 } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { copy } from '@/copy';

function MenuRow({
  icon: Icon,
  text,
  children,
  ...props
}: { icon: LucideIcon; text: { name: string; hint: string } } & React.ComponentProps<'button'>) {
  return (
    <button
      type="button"
      className="row-button mx-0 flex w-full items-center gap-3 text-left disabled:cursor-default disabled:opacity-45"
      {...props}
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-white/8">
        <Icon aria-hidden className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{text.name}</span>
        <span className="block text-xs text-muted-foreground">{text.hint}</span>
      </span>
      {children}
    </button>
  );
}

/** Every way to take the card out of the editor. */
export function ShareMenu({
  warning,
  problem,
  canSavePicture,
  onSend,
  onDownload,
  linkPanel,
}: {
  /** What the picture can give away. */
  warning: string | null;
  problem: string | null;
  canSavePicture: boolean;
  /** Null where the device cannot share a file. */
  onSend: (() => void) | null;
  onDownload: (format: 'png' | 'svg') => void;
  /** Null when no route is left for a link. */
  linkPanel: ReactNode | null;
}) {
  const [isLinkOpen, setIsLinkOpen] = useState(false);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button size="lg" className="rounded-full px-4">
          <Share2 />
          {copy.share.menu}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        aria-label={copy.share.menu}
        className="max-h-(--radix-popover-content-available-height) w-84 max-w-[calc(100vw-1.5rem)] gap-1 overflow-y-auto rounded-xl p-2"
      >
        {warning && <p className="px-2 py-1 text-xs leading-relaxed text-amber-200">{warning}</p>}
        {onSend && (
          <MenuRow
            icon={Share2}
            text={copy.share.send}
            disabled={!canSavePicture}
            onClick={onSend}
          />
        )}
        <MenuRow
          icon={ImageDown}
          text={copy.share.download.png}
          disabled={!canSavePicture}
          onClick={() => onDownload('png')}
        />
        <MenuRow
          icon={FileCode2}
          text={copy.share.download.svg}
          disabled={!canSavePicture}
          onClick={() => onDownload('svg')}
        />
        <MenuRow
          icon={Link}
          text={{ name: copy.share.link.open, hint: copy.share.link.openHint }}
          aria-expanded={isLinkOpen && linkPanel !== null}
          disabled={linkPanel === null}
          onClick={() => setIsLinkOpen(!isLinkOpen)}
        >
          <ChevronDown
            aria-hidden
            className={`size-4 text-muted-foreground transition-transform motion-reduce:transition-none ${isLinkOpen ? 'rotate-180' : ''}`}
          />
        </MenuRow>
        {isLinkOpen && linkPanel && <div className="px-2 pt-1">{linkPanel}</div>}
        {problem && (
          <p role="alert" className="px-2 py-1 text-xs text-destructive">
            {problem}
          </p>
        )}
      </PopoverContent>
    </Popover>
  );
}

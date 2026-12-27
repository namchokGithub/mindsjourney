import { Check, Copy, Share2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { copy } from '@/copy';
import { type SharedCard, createCardLink } from '@/share/link';

/** Makes the link before the user copies it, because browsers allow a copy only right after a tap. */
export function LinkPanel({
  shared,
  hint,
  makePicture,
}: {
  shared: SharedCard;
  hint: string;
  /** Goes along with the link where the device allows it. */
  makePicture: (() => Promise<File>) | null;
}) {
  const [made, setMade] = useState<{ shared: SharedCard; link: string | null } | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    let isStale = false;
    const finish = (link: string | null) => !isStale && setMade({ shared, link });
    createCardLink(location.origin + location.pathname, shared).then(finish, () => finish(null));
    return () => {
      isStale = true;
    };
  }, [shared]);
  const isReady = made?.shared === shared;
  const link = isReady ? made.link : null;

  const copyLink = async () => {
    if (!link) return;
    setProblem(null);
    try {
      await navigator.clipboard.writeText(link);
      setCopied(link);
    } catch {
      input.current?.select();
      setProblem(copy.share.link.copyFailed);
    }
  };
  const send = async () => {
    if (!link) return;
    setProblem(null);
    try {
      const withPicture = makePicture && { files: [await makePicture()], text: link };
      await navigator.share(
        withPicture && navigator.canShare?.(withPicture) ? withPicture : { url: link },
      );
    } catch (error) {
      // The user closed the menu of the device.
      if (error instanceof DOMException && error.name === 'AbortError') return;
      setProblem(copy.share.link.sendFailed);
    }
  };
  const isCopied = link !== null && copied === link;
  return (
    <section aria-label={copy.share.link.title} className="flex flex-col gap-2 pb-1">
      <p className="text-xs leading-relaxed text-muted-foreground">
        {copy.share.link.warning} {hint}
      </p>
      {isReady && !link ? (
        <p role="alert" className="text-xs text-destructive">
          {copy.share.link.failed}
        </p>
      ) : (
        <div className="flex gap-2">
          <Input
            ref={input}
            readOnly
            aria-label={copy.share.link.title}
            value={link ?? copy.share.link.making}
            onFocus={(event) => event.target.select()}
          />
          <Button variant="secondary" disabled={!link} onClick={copyLink}>
            {isCopied ? <Check /> : <Copy />}
            {isCopied ? copy.share.link.copied : copy.share.link.copy}
          </Button>
          {'share' in navigator && (
            <Button
              size="icon"
              variant="secondary"
              aria-label={copy.share.link.send}
              disabled={!link}
              onClick={send}
            >
              <Share2 />
            </Button>
          )}
        </div>
      )}
      <p role="status" className="sr-only">
        {isCopied && copy.share.link.copied}
      </p>
      {problem && (
        <p role="alert" className="text-xs text-destructive">
          {problem}
        </p>
      )}
    </section>
  );
}

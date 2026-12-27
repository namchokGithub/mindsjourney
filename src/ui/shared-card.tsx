import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { copy } from '@/copy';
import type { CardOptions } from '@/share/card';
import { type SharedCard as Shared, openCardLink } from '@/share/link';
import { type Outlines, loadOutlines } from '@/share/outlines';
import { CardCanvas } from './card-canvas';
import { describeCard } from './card-texts';
import { Logo } from './logo';

function CardView({ shared }: { shared: Shared }) {
  const { style, look, ratio, hasOutlines, facts, drawing, isTrip } = shared;
  const [outlines, setOutlines] = useState<Outlines | null>(null);
  useEffect(() => {
    // The card still works without the map behind it.
    if (hasOutlines)
      loadOutlines().then(
        (loaded) => setOutlines(() => loaded),
        () => undefined,
      );
  }, [hasOutlines]);
  const options = useMemo(
    (): CardOptions => ({ ...look, style, ratio, outlines, watermark: copy.appName }),
    [look, style, ratio, outlines],
  );
  const texts = useMemo(() => describeCard(facts), [facts]);
  return <CardCanvas drawing={drawing} isTrip={isTrip} options={options} texts={texts} />;
}

/** The page behind a card link. It reads only the link, never the data on this device. */
export default function SharedCard({ data, onOpenApp }: { data: string; onOpenApp: () => void }) {
  const [shared, setShared] = useState<Shared | 'loading' | 'broken'>('loading');
  useEffect(() => {
    let isStale = false;
    openCardLink(data).then(
      (opened) => !isStale && setShared(opened),
      () => !isStale && setShared('broken'),
    );
    return () => {
      isStale = true;
    };
  }, [data]);
  return (
    <main className="fixed inset-0 flex flex-col items-center gap-4 bg-background pt-[max(var(--page),env(safe-area-inset-top))] pr-[max(var(--page),env(safe-area-inset-right))] pb-[max(var(--page),env(safe-area-inset-bottom))] pl-[max(var(--page),env(safe-area-inset-left))] [--page:1rem] sm:[--page:2rem]">
      <div className="flex shrink-0 items-center gap-2">
        <Logo className="size-9" />
        <h1 className="font-semibold">{copy.shared.title}</h1>
      </div>
      <div className="flex min-h-0 w-full flex-1 items-center justify-center">
        {shared === 'broken' ? (
          <p role="alert" className="max-w-sm text-center text-pretty text-muted-foreground">
            {copy.shared.broken}
          </p>
        ) : (
          shared !== 'loading' && <CardView shared={shared} />
        )}
      </div>
      <div className="flex shrink-0 flex-col items-center gap-3 text-center">
        <p className="max-w-md text-sm text-pretty text-muted-foreground">{copy.shared.body}</p>
        <Button size="lg" onClick={onOpenApp}>
          {copy.shared.open}
        </Button>
      </div>
    </main>
  );
}

import { type Ref, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { copy } from '@/copy';
import { cn } from '@/lib/utils';
import { type Card, type CardOptions, type CardTexts, type Drawing, buildCard } from '@/share/card';
import { loadLogo } from '@/share/logo';
import { createMeasure, loadCardFont, paintCard } from '@/share/paint';

export type CardHandle = { canvas: HTMLCanvasElement; card: Card };

/** Shows a card in the size that fits. The canvas has the full size of the picture times `scale`. */
export function CardCanvas({
  ref,
  drawing,
  isTrip,
  options,
  texts,
  scale = 1,
  isDecorative = false,
  className,
}: {
  ref?: Ref<CardHandle | null>;
  drawing: Drawing;
  isTrip: boolean;
  options: CardOptions;
  texts: CardTexts;
  scale?: number;
  /** The text next to the card already says what it is. */
  isDecorative?: boolean;
  className?: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const card = useRef<Card>(null);
  const [logo, setLogo] = useState<HTMLImageElement | null>(null);
  const [isFontReady, setIsFontReady] = useState(false);
  useImperativeHandle(ref, () => ({
    get canvas() {
      return canvas.current!;
    },
    get card() {
      return card.current!;
    },
  }));

  useEffect(() => {
    loadLogo().then(setLogo, () => undefined);
    // Without the font the card still works, with the default one.
    loadCardFont().then(
      () => setIsFontReady(true),
      () => undefined,
    );
  }, []);

  useEffect(() => {
    const context = canvas.current?.getContext('2d');
    if (!context) return;
    card.current = buildCard(drawing, isTrip, options, texts, createMeasure(context));
    paintCard(context, card.current, logo, scale);
  }, [drawing, isTrip, options, texts, isFontReady, logo, scale]);

  return (
    <canvas
      ref={canvas}
      {...(isDecorative
        ? { 'aria-hidden': true }
        : { role: 'img', 'aria-label': copy.share.preview })}
      className={cn(
        'max-h-full max-w-full rounded-md ring-1 ring-foreground/10',
        options.background === 'transparent' &&
          (options.tone === 'paper' ? 'checkers-light' : 'checkers'),
        className,
      )}
    />
  );
}

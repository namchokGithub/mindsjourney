import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { Logo } from './logo';

/**
 * The logo, alive: it sways while vehicles pass by. Decoration, so the still logo stands in its
 * place until the animation is there, when it does not load, and for users who want less motion.
 */
export function Mascot({ className }: { className?: string }) {
  const container = useRef<HTMLDivElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let isStale = false;
    let stop = () => {};
    const play = async () => {
      const [{ default: lottie }, animationData] = await Promise.all([
        // The light player draws SVG and has no expressions, which would need `eval`.
        import('lottie-web/build/player/lottie_light'),
        fetch(`${import.meta.env.BASE_URL}images/lottie.json`).then((file) => file.json()),
      ]);
      if (isStale || !container.current) return;
      const animation = lottie.loadAnimation({
        container: container.current,
        renderer: 'svg',
        animationData,
      });
      stop = () => animation.destroy();
      setIsPlaying(true);
    };
    play().catch(() => undefined);
    return () => {
      isStale = true;
      stop();
    };
  }, []);

  return (
    <div aria-hidden className={cn('relative shrink-0 select-none', className)}>
      {/* Where the animation has the same figure in its first frame. */}
      {!isPlaying && <Logo className="absolute top-[13.3%] left-[12%] size-[76%]" />}
      <div ref={container} className="size-full" />
    </div>
  );
}

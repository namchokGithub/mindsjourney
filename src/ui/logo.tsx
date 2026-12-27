import { cn } from '@/lib/utils';

/** Decoration. The name of the app always stands next to it or in the title of the page. */
export function Logo({ className }: { className?: string }) {
  return (
    <img
      src={`${import.meta.env.BASE_URL}images/mindsjourney-256x256.webp`}
      alt=""
      width={256}
      height={256}
      draggable={false}
      className={cn('shrink-0 select-none', className)}
    />
  );
}

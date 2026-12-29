import { Info } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { copy } from '@/copy';
import { cn } from '@/lib/utils';
import { version } from '../../package.json';
import { Hint } from './hint';

/** The marks come from Simple Icons (CC0), because Lucide has no brands. */
const LINKS = [
  {
    name: copy.info.github,
    href: 'https://github.com/namchokGithub/mindsjourney',
    mark: 'M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12',
  },
  {
    name: copy.info.linkedin,
    href: 'https://www.linkedin.com/in/namchok-singhachai/',
    mark: 'M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z',
  },
];

function Mark({ path }: { path: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-4 shrink-0 fill-current">
      <path d={path} />
    </svg>
  );
}

/** The version and the links in one quiet row. */
export function AppInfo({ className }: { className?: string }) {
  return (
    <div className={cn('flex items-center text-xs text-muted-foreground', className)}>
      <span className="px-1.5 tabular-nums">{copy.info.version(version)}</span>
      {LINKS.map(({ name, href, mark }) => (
        <Hint key={name} text={name}>
          <a
            href={href}
            target="_blank"
            rel="noreferrer"
            aria-label={name}
            className="grid size-7 place-items-center rounded-md outline-none hover:bg-white/8 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:size-11"
          >
            <Mark path={mark} />
          </a>
        </Hint>
      ))}
    </div>
  );
}

/** The same behind one button, for small windows. */
export function AppInfoButton({ className }: { className?: string }) {
  return (
    <Popover>
      <div className={className}>
        <PopoverTrigger asChild>
          <Button size="icon-sm" variant="ghost" aria-label={copy.info.open}>
            <Info />
          </Button>
        </PopoverTrigger>
      </div>
      <PopoverContent align="start" aria-label={copy.info.open} className="w-56 gap-0.5 p-1.5">
        <p className="flex justify-between gap-2 px-2 py-1.5">
          <span className="font-medium">{copy.appName}</span>
          <span className="text-muted-foreground tabular-nums">{copy.info.version(version)}</span>
        </p>
        {LINKS.map(({ name, href, mark }) => (
          <a
            key={name}
            href={href}
            target="_blank"
            rel="noreferrer"
            className="flex min-h-9 items-center gap-2.5 rounded-md px-2 outline-none hover:bg-white/8 focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11"
          >
            <Mark path={mark} />
            {name}
          </a>
        ))}
      </PopoverContent>
    </Popover>
  );
}

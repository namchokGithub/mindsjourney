import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { copy } from '@/copy';
import type { PackGroup } from '@/globe/map-packs';
import {
  type PackDownload,
  dismissPackFailure,
  retryPacks,
  usePackStore,
} from '@/globe/pack-store';
import { cn } from '@/lib/utils';

const toMegabytes = (bytes: number) => Math.round(bytes / 1e6);

function PackMessage({ group, download }: { group: PackGroup; download: PackDownload }) {
  const { name, failed } = copy.map.packs[group];
  if (download.status === 'failed')
    return (
      <div role="alert" className="panel flex w-64 items-center gap-1 py-1 pr-1 pl-3 text-xs">
        <span className="flex-1">{failed}</span>
        <Button size="sm" variant="secondary" onClick={() => retryPacks(group)}>
          {copy.map.retry}
        </Button>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={copy.import.dismiss}
          onClick={() => dismissPackFailure(group)}
        >
          <X />
        </Button>
      </div>
    );
  const { loadedBytes, totalBytes } = download;
  return (
    <div className="panel w-52 px-3 py-2 text-xs">
      <p className="flex justify-between gap-2">
        {copy.map.loading(name)}
        <span className="text-muted-foreground tabular-nums">
          {copy.map.loaded(toMegabytes(loadedBytes), toMegabytes(totalBytes))}
        </span>
      </p>
      <Progress
        value={Math.min(100, Math.round((loadedBytes / totalBytes) * 100))}
        aria-label={copy.map.loading(name)}
        className="mt-1.5"
      />
    </div>
  );
}

/** Downloads of map pictures and streets, which can take minutes on a slow network. */
export function PackStatus({ className }: { className: string }) {
  const downloads = usePackStore((state) => state.downloads);
  const entries = Object.entries(downloads) as [PackGroup, PackDownload | undefined][];
  return (
    <div className={cn('flex flex-col gap-2 empty:hidden', className)}>
      {entries.map(
        ([group, download]) =>
          download && <PackMessage key={group} group={group} download={download} />,
      )}
    </div>
  );
}

import { Check, CloudOff, Download, type LucideIcon, TriangleAlert, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { copy } from '@/copy';
import { type PackGroup, bytesOf } from '@/globe/map-packs';
import {
  type PackDownload,
  type PackState,
  dismissPackFailure,
  packStateOf,
  retryPacks,
  usePackStore,
} from '@/globe/pack-store';
import { cn } from '@/lib/utils';
import { useIsOnline } from './use-is-online';

const toMegabytes = (bytes: number) => Math.round(bytes / 1e6);
const toPercent = ({ loadedBytes, totalBytes }: { loadedBytes: number; totalBytes: number }) =>
  Math.min(100, Math.round((loadedBytes / totalBytes) * 100));

function PackMessage({
  group,
  download,
  className,
}: {
  group: PackGroup;
  download: PackDownload;
  className: string;
}) {
  const { name, failed } = copy.map.packs[group];
  if (download.status === 'failed')
    return (
      <div role="alert" className={cn(className, 'flex items-center gap-1 py-1 pr-1 pl-3 text-xs')}>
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
    <div className={cn(className, 'px-3 py-2 text-xs')}>
      <p className="flex justify-between gap-2">
        {copy.map.loading(name)}
        <span className="text-muted-foreground tabular-nums">
          {copy.map.loaded(toMegabytes(loadedBytes), toMegabytes(totalBytes))}
        </span>
      </p>
      <Progress
        value={toPercent(download)}
        aria-label={copy.map.loading(name)}
        className="mt-1.5"
      />
    </div>
  );
}

/** Downloads of map pictures and streets, which can take minutes on a slow network. */
export function PackDownloads({
  groups,
  className,
  itemClassName,
}: {
  /** Leave out to show all downloads. */
  groups?: readonly PackGroup[];
  className?: string;
  itemClassName: string;
}) {
  const downloads = usePackStore((state) => state.downloads);
  const entries = Object.entries(downloads) as [PackGroup, PackDownload | undefined][];
  return (
    <div className={cn('flex flex-col gap-2 empty:hidden', className)}>
      {entries.map(
        ([group, download]) =>
          download &&
          (!groups || groups.includes(group)) && (
            <PackMessage key={group} group={group} download={download} className={itemClassName} />
          ),
      )}
    </div>
  );
}

const STATE_ICONS: Record<PackState, LucideIcon | null> = {
  saved: Check,
  missing: Download,
  unreachable: CloudOff,
  failed: TriangleAlert,
  loading: null,
};

/** Says whether a part of the map is on this device, and how large its download is if not. */
export function PackBadge({ group, className }: { group: PackGroup; className?: string }) {
  const isOnline = useIsOnline();
  const download = usePackStore((state) => state.downloads[group]);
  const isSaved = usePackStore((state) => state.saved.includes(group));
  const state = packStateOf({ download, isSaved, isOnline });
  const Icon = STATE_ICONS[state];
  const text =
    state === 'missing'
      ? copy.map.megabytes(toMegabytes(bytesOf(group)))
      : download?.status === 'loading'
        ? copy.map.percent(toPercent(download))
        : copy.map.states[state];
  return (
    <span
      className={cn(
        'flex items-center gap-1 text-xs leading-none whitespace-nowrap text-muted-foreground tabular-nums',
        className,
      )}
    >
      {Icon && <Icon aria-hidden className="size-3 shrink-0" />}
      {text}
    </span>
  );
}

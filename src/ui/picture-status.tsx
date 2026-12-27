import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { copy } from '@/copy';
import { dismissPictureFailure, retryPictures, usePictureStore } from '@/globe/picture-store';
import { cn } from '@/lib/utils';

const toMegabytes = (bytes: number) => Math.round(bytes / 1e6);

/** The download of the sharp map pictures, which can take minutes on a slow network. */
export function PictureStatus({ className }: { className: string }) {
  const { download } = usePictureStore();
  if (download.status === 'idle') return null;
  const { name } = copy.map.styles[download.style];
  if (download.status === 'failed')
    return (
      <div
        role="alert"
        className={cn('panel flex w-64 items-center gap-1 py-1 pr-1 pl-3 text-xs', className)}
      >
        <span className="flex-1">{copy.map.failed(name)}</span>
        <Button size="sm" variant="secondary" onClick={retryPictures}>
          {copy.map.retry}
        </Button>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={copy.import.dismiss}
          onClick={dismissPictureFailure}
        >
          <X />
        </Button>
      </div>
    );
  const { loadedBytes, totalBytes } = download;
  return (
    <div className={cn('panel w-52 px-3 py-2 text-xs', className)}>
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

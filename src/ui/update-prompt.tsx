import { useRegisterSW } from 'virtual:pwa-register/react';
import { Button } from '@/components/ui/button';
import { copy } from '@/copy';

export function UpdatePrompt() {
  const {
    needRefresh: [isReady, setIsReady],
    updateServiceWorker,
  } = useRegisterSW();
  if (!isReady) return null;
  return (
    <div
      role="status"
      className="panel absolute top-[calc(var(--edge-top)+4rem)] right-(--edge-right) left-(--edge-left) z-30 mx-auto flex max-w-sm items-center gap-2 p-3 text-sm"
    >
      <span className="flex-1">{copy.update.ready}</span>
      <Button size="sm" variant="ghost" onClick={() => setIsReady(false)}>
        {copy.update.later}
      </Button>
      <Button size="sm" onClick={() => void updateServiceWorker(true)}>
        {copy.update.reload}
      </Button>
    </div>
  );
}

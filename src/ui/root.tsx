import { lazy, Suspense, useEffect, useState } from 'react';
import { readCardData } from '@/share/link-hash';
import { App } from './app';

const SharedCard = lazy(() => import('./shared-card'));

/** Shows the card of a card link, and otherwise the app. */
export function Root() {
  const [data, setData] = useState(() => readCardData(location.hash));
  useEffect(() => {
    const read = () => setData(readCardData(location.hash));
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);
  if (data === null) return <App />;
  const openApp = () => {
    // The routes of somebody else should not stay in the address of this tab.
    history.replaceState(null, '', location.pathname + location.search);
    setData(null);
  };
  return (
    <Suspense>
      <SharedCard key={data} data={data} onOpenApp={openApp} />
    </Suspense>
  );
}

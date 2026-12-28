import { beforeEach, expect, it, vi } from 'vitest';
import type { ViewRequest } from './types';

const sent: ViewRequest[] = [];
let answer: (response: unknown) => void = () => undefined;

beforeEach(() => {
  sent.length = 0;
  vi.resetModules();
  const saved = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => saved.set(key, value),
    removeItem: (key: string) => saved.delete(key),
  });
  vi.stubGlobal(
    'Worker',
    class {
      set onmessage(listen: (event: { data: unknown }) => void) {
        answer = (data) => listen({ data });
      }
      postMessage(message: ViewRequest) {
        sent.push(message);
      }
    },
  );
});

const oldRange = { fromDay: 100, toDay: 130 };
const newRange = { fromDay: 0, toDay: 130 };

it('keeps new dates when the transport filter changes before the view arrives', async () => {
  const { hideModes, setRange, useViewStore } = await import('./store');
  useViewStore.setState({ view: { range: oldRange } as never, range: oldRange });
  setRange(newRange);
  expect(useViewStore.getState().range).toEqual(newRange);
  hideModes(['car' as never]);
  expect(sent.map(({ range }) => range)).toEqual([newRange, newRange]);
});

it('keeps the default dates of a new import when the transport filter changes before they arrive', async () => {
  const { hideModes, reloadView, useViewStore } = await import('./store');
  useViewStore.setState({ view: { range: oldRange } as never, range: oldRange });
  reloadView();
  hideModes([]);
  expect(sent.map(({ range }) => range)).toEqual([null, null]);
});

it('goes to the days on which another file counts now, unless some of them are in view', async () => {
  const { reloadDays, useViewStore } = await import('./store');
  useViewStore.setState({ range: oldRange });
  reloadDays([{ fromDay: 0, toDay: 5 }]);
  useViewStore.setState({ range: oldRange });
  reloadDays([
    { fromDay: 0, toDay: 5 },
    { fromDay: 10, toDay: 90 },
  ]);
  useViewStore.setState({ range: oldRange });
  reloadDays([{ fromDay: 0, toDay: 100 }]);
  expect(sent.map(({ range }) => range)).toEqual([
    { fromDay: 0, toDay: 5 },
    { fromDay: 61, toDay: 90 },
    oldRange,
  ]);
});

it('starts with the dates from before a reload of the page', async () => {
  const schedule = { starts: [], seconds: [], durations: [] };
  const respond = (range: typeof newRange | null) =>
    answer({
      kind: 'view',
      id: sent.at(-1)!.id,
      extent: range,
      view: range && { range, schedule },
    });
  const load = async () => {
    vi.resetModules();
    const store = await import('./store');
    store.startView();
    return store;
  };
  const { setRange } = await load();
  setRange(newRange);
  respond(newRange);
  const { reloadView } = await load();
  expect(sent.at(-1)!.range).toEqual(newRange);
  // Without data there is nothing to go back to.
  reloadView();
  respond(null);
  await load();
  expect(sent.at(-1)!.range).toBeNull();
});

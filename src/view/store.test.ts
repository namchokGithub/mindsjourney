import { beforeEach, expect, it, vi } from 'vitest';
import type { ViewRequest } from './types';

const sent: ViewRequest[] = [];

beforeEach(() => {
  sent.length = 0;
  vi.resetModules();
  vi.stubGlobal(
    'Worker',
    class {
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

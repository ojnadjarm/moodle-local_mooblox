import { afterEach, describe, expect, it, vi } from 'vitest';
import { Logbook } from '../../src/sea/logbook';
import { JournalView } from '../../src/sea/journal-view';

/** A DOM element stand-in: plain fields plus a no-op for any method. */
const fakeElement = (): unknown =>
  new Proxy({ style: {}, hidden: false, dataset: {}, children: [] } as Record<string | symbol, unknown>, {
    get: (t, k) => (k in t ? t[k] : () => fakeElement()),
    set: (t, k, v) => ((t[k] = v), true),
  });

describe('logbook frees the cursor like the chart (T2665 follow-up)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('tells the game when it opens and closes, once per change', () => {
    vi.stubGlobal('document', { getElementById: () => null, createElement: fakeElement, head: fakeElement() });
    const calls: boolean[] = [];
    const view = new JournalView(fakeElement() as HTMLElement, new Logbook(1, null, true), (open) => calls.push(open));
    view.toggle(false);
    view.toggle();
    view.toggle(true);
    expect(view.open).toBe(true);
    view.toggle();
    expect(calls).toEqual([true, false]);
  });
});

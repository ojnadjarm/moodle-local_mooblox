import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Logbook } from '../../src/sea/logbook';
import { JournalView } from '../../src/sea/journal-view';

/** Just enough DOM for the logbook's constructor, toggle and render. */
const fakeElement = (): Record<string, unknown> => ({
  style: {},
  hidden: false,
  setAttribute: () => undefined,
  toggleAttribute: () => undefined,
  append: () => undefined,
  appendChild: () => undefined,
  addEventListener: () => undefined,
  insertAdjacentHTML: () => undefined,
});

const log = { voyages: [], best: null, collected: 0, seen: () => 0 } as unknown as Logbook;

describe('logbook frees the cursor (T2667)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('tells the game when it opens and closes, once per change', () => {
    vi.stubGlobal('document', { getElementById: () => null, createElement: fakeElement, head: fakeElement() });
    const calls: boolean[] = [];
    const book = new JournalView(fakeElement() as unknown as HTMLElement, log, (open) => calls.push(open));
    book.toggle(false);
    book.toggle();
    book.toggle(true);
    expect(book.open).toBe(true);
    book.toggle();
    expect(calls).toEqual([true, false]);
  });
});

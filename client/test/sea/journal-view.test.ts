import { afterEach, describe, expect, it, vi } from 'vitest';
import { Logbook } from '../../src/sea/logbook';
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

describe('logbook writes each sighting once (T2673)', () => {
  afterEach(() => vi.unstubAllGlobals());

  const memory = (): Pick<Storage, 'getItem' | 'setItem'> => {
    const m = new Map<string, string>();
    return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
  };

  it('a second sighting on the voyage adds no line and no count', () => {
    const book = new Logbook(41, memory());
    book.setSail('Home');
    expect(book.note('spot', 'Dolphins')).toBe(true);
    book.note('catch', 'Golden Guppy', 0.3);
    expect(book.note('spot', 'Dolphins')).toBe(false);
    book.note('spot', 'Dolphins');
    expect(book.voyages[0]!.entries.filter((e) => e.kind === 'spot')).toEqual([{ kind: 'spot', name: 'Dolphins', n: 1 }]);
    expect(book.seen('Dolphins')).toBe(1);
    book.setSail('Arena');
    book.note('spot', 'Dolphins');
    expect(book.voyages[1]!.entries).toEqual([{ kind: 'spot', name: 'Dolphins', n: 1 }]);
    expect(book.seen('Dolphins')).toBe(1);
    expect(book.collected).toBe(2);
  });

  it('an old save with counted sightings loads and shows no count', () => {
    const store = memory();
    store.setItem('mooblox-sea-log-42', JSON.stringify({ voyages: [{ n: 1, from: 'Home', to: null, entries: [{ kind: 'spot', name: 'Whale', n: 3 }] }], seen: { Whale: 3 }, best: null }));
    const book = new Logbook(42, store);
    const made: Record<string, unknown>[] = [];
    vi.stubGlobal('document', { getElementById: () => null, createElement: () => {
        const e = fakeElement();
        e.insertAdjacentHTML = (_: string, h: string) => void (e.innerHTML = String(e.innerHTML ?? '') + h);
        made.push(e);
        return e;
      }, head: fakeElement() });
    new JournalView(fakeElement() as unknown as HTMLElement, book).toggle(true);
    const html = made.map((e) => String(e.innerHTML ?? '')).join('');
    expect(html).toContain('Spotted Whale');
    expect(html).not.toContain('×');
    expect(html).not.toContain('class="times"');
    expect(book.collected).toBe(1);
  });
});

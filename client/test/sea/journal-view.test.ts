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

const log = { entries: [], best: null, collected: 0, seen: () => 0 } as unknown as Logbook;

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

describe('logbook writes each thing once ever (T2674)', () => {
  afterEach(() => vi.unstubAllGlobals());

  const memory = (): Pick<Storage, 'getItem' | 'setItem'> => {
    const m = new Map<string, string>();
    return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
  };

  /** The journal's HTML for `book`. */
  const render = (book: Logbook): string => {
    const made: Record<string, unknown>[] = [];
    vi.stubGlobal('document', { getElementById: () => null, createElement: () => {
        const e = fakeElement();
        e.insertAdjacentHTML = (_: string, h: string) => void (e.innerHTML = String(e.innerHTML ?? '') + h);
        made.push(e);
        return e;
      }, head: fakeElement() });
    new JournalView(fakeElement() as unknown as HTMLElement, book).toggle(true);
    return made.map((e) => String(e.innerHTML ?? '')).join('');
  };
  const times = (html: string, text: string): number => html.split(text).length - 1;

  it('a sight met on two voyages and after a reload is one line, with no voyage grouping', () => {
    const store = memory();
    store.setItem('mooblox-sea-log-41', JSON.stringify({
      voyages: [
        { n: 1, from: 'Home', to: 'Arena', entries: [{ kind: 'spot', name: 'Dolphins', n: 1 }, { kind: 'catch', name: 'Golden Guppy', n: 2, size: 0.4 }] },
        { n: 2, from: 'Arena', to: null, entries: [{ kind: 'spot', name: 'Dolphins', n: 1 }, { kind: 'spot', name: 'Whale', n: 1 }] },
      ],
      seen: { Dolphins: 1, Whale: 1, 'Golden Guppy': 2 },
      best: { name: 'Golden Guppy', size: 0.4 },
    }));
    const book = new Logbook(41, store);
    expect(book.note('spot', 'Dolphins')).toBe(false);
    book.arrive('Home');
    book.note('spot', 'Dolphins');
    const again = new Logbook(41, store);
    again.note('spot', 'Dolphins');
    const html = render(new Logbook(41, store));
    expect(times(html, 'Spotted Dolphins')).toBe(1);
    expect(times(html, 'Spotted Whale')).toBe(1);
    expect(times(html, 'Caught Golden Guppy')).toBe(1);
    expect(html).not.toMatch(/voyage/i);
    expect(html).not.toContain('×');
  });

  it('an old save with counted sightings loads as one line per thing, no count', () => {
    const store = memory();
    store.setItem('mooblox-sea-log-42', JSON.stringify({ voyages: [{ n: 1, from: 'Home', to: null, entries: [{ kind: 'spot', name: 'Whale', n: 3 }, { kind: 'spot', name: 'Whale', n: 2 }] }], seen: { Whale: 3 }, best: null }));
    const book = new Logbook(42, store);
    const html = render(book);
    expect(times(html, 'Spotted Whale')).toBe(1);
    expect(html).not.toContain('×');
    expect(html).not.toContain('class="times"');
    expect(book.collected).toBe(1);
  });
});

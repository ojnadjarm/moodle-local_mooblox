import { afterEach, describe, expect, it, vi } from 'vitest';
import { MarkStore, type Destination } from '../../src/domain/destination';
import type { ChartHit, ChartLink } from '../../src/sea/chart-world';
import { NextMark } from '../../src/sea/next-mark';
import { SeaMap } from '../../src/sea/sea-map';

interface Fake {
  tag: string;
  className: string;
  textContent: string;
  hidden: boolean;
  children: Fake[];
  style: Record<string, string>;
  dataset: Record<string, string>;
  on: Record<string, (e?: unknown) => void>;
  [k: string]: unknown;
}

/** A DOM element that keeps its children, text and listeners. */
function fake(tag: string): Fake {
  const el: Fake = {
    tag,
    className: '',
    textContent: '',
    hidden: false,
    children: [],
    style: {},
    dataset: {},
    on: {},
    clientWidth: 1000,
    clientHeight: 700,
    offsetWidth: 300,
    offsetHeight: 120,
    classList: { add: () => undefined, remove: () => undefined, toggle: () => undefined },
    setAttribute: () => undefined,
    getContext: () => null,
    append: (...c: Fake[]) => void el.children.push(...c),
    appendChild: (c: Fake) => void el.children.push(c),
    replaceChildren: (...c: Fake[]) => void (el.children = [...c]),
    addEventListener: (type: string, fn: (e?: unknown) => void) => void (el.on[type] = fn),
    querySelectorAll: () => [],
  };
  return el;
}

const all = (el: Fake): Fake[] => [el, ...el.children.flatMap(all)];

describe('unmark on the chart, not the compass (T2769)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('the compass strip has no clear-mark button', () => {
    vi.stubGlobal('document', { getElementById: () => null, createElement: fake, head: fake('head') });
    const host = fake('div');
    new NextMark(host as unknown as HTMLElement);
    expect(all(host).filter((e) => e.tag === 'button')).toEqual([]);
  });

  it('tapping the marked glyph offers Clear mark on its card, which empties the one mark', () => {
    vi.stubGlobal('document', { getElementById: () => null, createElement: fake, head: fake('head') });
    const store = new MarkStore('', async () => undefined);
    const link: ChartLink = {
      start: 'world',
      here: 'hub',
      hubName: 'Harbour',
      world: () => null,
      mark: () => store.mark,
      clear: () => store.clear(),
      offer: (dest: Destination) => (store.set(dest), ''),
    };
    const chart = new SeaMap(fake('div') as unknown as HTMLElement, () => undefined, link);
    const hit: ChartHit = { x: 100, y: 100, r: 20, dest: { kind: 'course', course: 7 }, name: 'Course 7', here: false };
    (chart as unknown as { hits: ChartHit[] }).hits = [hit];
    const card = (): Fake => (chart as unknown as { card: Fake }).card;
    const clearButton = (): Fake | undefined => all(card()).find((e) => e.tag === 'button' && e.className.includes('unmark'));

    chart.probe.tap(100, 100);
    expect(store.mark).toEqual({ kind: 'course', course: 7 });
    expect(clearButton()).toBeDefined();

    chart.probe.tap(100, 100);
    expect(store.mark).toEqual({ kind: 'course', course: 7 });
    clearButton()!.on['click']!();
    expect(store.mark).toBeNull();
    expect(clearButton()).toBeUndefined();
  });
});

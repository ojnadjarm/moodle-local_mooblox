import { afterEach, describe, expect, it, vi } from 'vitest';
import { legendLabels, SeaMap } from '../../src/sea/sea-map';

/** Just enough DOM for the chart's constructor and toggle. */
const fakeElement = (): Record<string, unknown> => ({
  style: {},
  dataset: {},
  hidden: false,
  setAttribute: () => undefined,
  append: () => undefined,
  appendChild: () => undefined,
  addEventListener: () => undefined,
});

describe('sea chart frees the cursor (T2665)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('tells the game when it opens and closes, once per change', () => {
    vi.stubGlobal('document', { getElementById: () => null, createElement: fakeElement, head: fakeElement() });
    const calls: boolean[] = [];
    const chart = new SeaMap(fakeElement() as unknown as HTMLElement, (open) => calls.push(open));
    chart.toggle(false);
    chart.toggle();
    chart.toggle(true);
    expect(chart.open).toBe(true);
    chart.toggle();
    expect(calls).toEqual([true, false]);
  });
});

describe('chart legend', () => {
  it('lists "Next port" only while a Next mark exists', () => {
    expect(legendLabels(2)).toContain('Next port');
    expect(legendLabels(0)).toContain('Next port');
    expect(legendLabels(null)).not.toContain('Next port');
    expect(legendLabels(null)).toHaveLength(5);
  });
});

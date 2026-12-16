import { describe, expect, it } from 'vitest';
import fixture from '../fixtures/get_world_demo.json';
import { FakeGateway } from '../../src/moodle/fake-gateway';
import { IslandLayout } from '../../src/world/island-layout';
import { CAMPUS } from '../../src/world/look';
import { SeaLayout } from '../../src/sea/sea-layout';
import { asleep, chartType, contrast, TEXT_PAIRS } from '../../src/sea/chart-ink';
import { chartLayout, spread } from '../../src/sea/chart-plan';

/** The chart panel (CSS px) at the five layout widths: 400 × 800 touch, 768 × 1024, 1366 × 768, 1920 × 1080, 2560 × 1440. */
const PANELS = [
  [376, 690],
  [722, 860],
  [1180, 658],
  [1180, 860],
  [1536, 1094],
] as const;

const islandsOf = async (extra: number) => {
  const course = structuredClone(fixture);
  course.sections.push(...Array.from({ length: extra }, (_, k) => ({ ...structuredClone(fixture.sections[1]!), id: 100 + k, name: `Extra ${k}`, modules: fixture.sections[1]!.modules.map((m) => ({ ...m, id: 1000 + k })) })));
  const world = await new FakeGateway(course).getWorld(30);
  const l = new SeaLayout(new IslandLayout(CAMPUS.size)).layout(world);
  return [...l.hubs, ...l.zones];
};

describe('sea chart design (T2668)', () => {
  it('keeps every text at a size a phone reads, at all five widths', () => {
    for (const [w, h] of PANELS) {
      const t = chartType(w, h);
      expect(t.name).toBeGreaterThanOrEqual(13);
      expect(t.next).toBeGreaterThanOrEqual(14);
      expect(t.title).toBeGreaterThanOrEqual(19);
      expect(t.legend).toBeGreaterThanOrEqual(12);
      expect(t.pip).toBeGreaterThanOrEqual(8);
    }
  });

  it('gives every text WCAG AA contrast on what it is drawn over (3:1 only for large bold text)', () => {
    for (const [w, h] of PANELS) {
      const t = chartType(w, h);
      for (const p of TEXT_PAIRS) expect(contrast(p.fg, p.bg), `${p.what} at ${w}`).toBeGreaterThanOrEqual(t[p.size] >= 18.66 ? 3 : 4.5);
    }
  });

  it('draws every island, beach and cliff inside the sea and clear of the title, on a small and a big course, at 1x and 2x', async () => {
    for (const extra of [0, 14]) {
      const islands = await islandsOf(extra);
      for (const [cw, ch] of PANELS)
        for (const dpr of [1, 2]) {
          const t = chartType(cw, ch);
          const u = t.unit * dpr;
          const p = chartLayout(islands, cw * dpr, ch * dpr, u, t.title * dpr);
          for (const d of p.discs) {
            const reach = d.r * 1.16;
            const cliff = Math.max(3.5 * u, d.r * 0.17);
            expect(d.x - reach, `left at ${cw}`).toBeGreaterThanOrEqual(p.sea.x);
            expect(d.x + reach, `right at ${cw}`).toBeLessThanOrEqual(p.sea.x + p.sea.w);
            expect(d.y - d.r * 1.04, `top at ${cw}`).toBeGreaterThanOrEqual(p.titleY + p.titleH);
            expect(d.y + cliff * 1.05 + reach, `bottom at ${cw}`).toBeLessThanOrEqual(p.sea.y + p.sea.h);
          }
        }
    }
  });

  it('spreads sights and treasures so no two marks sit on each other', () => {
    const pile = [
      { x: 100, y: 100 },
      { x: 100, y: 100 },
      { x: 104, y: 98 },
      { x: 300, y: 300 },
      { x: 110, y: 105 },
    ];
    const out = spread(pile, 23);
    for (let i = 0; i < out.length; i++)
      for (let j = i + 1; j < out.length; j++) expect(Math.hypot(out[i]!.x - out[j]!.x, out[i]!.y - out[j]!.y)).toBeGreaterThanOrEqual(23 - 1e-6);
    expect(out[3]).toEqual({ x: 300, y: 300 });
  });

  it('greys a sleeping island the way the world does (luminance x 0.8 + 0.12)', () => {
    expect(asleep('#000000')).toBe('#1f1f1f');
    expect(asleep('#ffffff')).toBe('#ebebeb');
    const g = asleep('#4b974b');
    expect(g.slice(1, 3)).toBe(g.slice(3, 5));
  });
});

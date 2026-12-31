import { describe, expect, it } from 'vitest';
import fixture from '../fixtures/get_world_demo.json';
import { FakeGateway } from '../../src/moodle/fake-gateway';
import { chartType } from '../../src/sea/chart-ink';
import { chartLayout, hitAt, hitsCircle, type ChartLayout } from '../../src/sea/chart-plan';
import { landDisc, markSpots, portDiscs, portOf, type ChartIsland, type Disc } from '../../src/sea/chart-room';
import { harbours, wrap } from '../../src/sea/ports';
import { SeaLayout } from '../../src/sea/sea-layout';
import { IslandLayout } from '../../src/world/island-layout';
import { CAMPUS } from '../../src/world/look';

/** The map's sheet (CSS px) at 1366 × 768 and on a 400 × 800 phone. */
const SHEETS = { desktop: [1180, 658], phone: [376, 690] } as const;
const SECTIONS = [3, 5, 8, 9, 12, 16, 20, 24, 52];

/** The islands of a made-up course of `n` sections, 1 to 9 activities each. */
async function sea(n: number): Promise<ChartIsland[]> {
  const like = fixture.sections[1]!;
  const sections = Array.from({ length: n }, (_, k) => ({
    ...structuredClone(like),
    id: 100 + k,
    modules: Array.from({ length: 1 + ((k * 5) % 9) }, (_m, m) => ({ ...structuredClone(like.modules[m % like.modules.length]!), id: 1000 + k * 20 + m })),
  }));
  const l = new SeaLayout(new IslandLayout(CAMPUS.size)).layout(await new FakeGateway({ ...structuredClone(fixture), sections }).getWorld(30));
  const ports = harbours(l);
  return [...l.hubs, ...l.zones].map((c, i) => ({ x: c.x, z: c.z, radius: c.radius, port: ports[i]! }));
}

interface Case {
  readonly tag: string;
  readonly isl: ChartIsland[];
  readonly u: number;
  readonly bar: { x: number; y: number; w: number; h: number };
  readonly plan: ChartLayout;
  /** Per island: its land, then its port's badge and lighthouse. */
  readonly parts: Disc[][];
}

const cases: Case[] = [];
for (const n of SECTIONS) {
  const isl = await sea(n);
  for (const [name, [w, h]] of Object.entries(SHEETS)) {
    const t = chartType(w, h);
    const u = t.unit;
    const wide = Math.min(w, 560);
    const bar = { x: (w - wide) / 2, y: h - 66, w: wide, h: 66 };
    const names = [150, 110, 76].map((most) => isl.map((_, i) => ({ w: Math.min(most, 50 + ((i * 37) % 130)) * Math.max(1, u), h: 34 * Math.max(1, u) })));
    const plan = chartLayout(isl, w, h, u, t.title, bar, names);
    cases.push({ tag: `${n} sections, ${name}`, isl, u, bar, plan, parts: plan.discs.map((d, i) => [landDisc(d, u), ...portDiscs(portOf(isl[i]!, d, u).port, u)]) });
  }
}

describe.each(cases)('the course map, $tag', ({ isl, u, bar, plan, parts }) => {
  it('draws no island, port or lighthouse on another', () => {
    for (let i = 0; i < parts.length; i++)
      for (let j = i + 1; j < parts.length; j++)
        for (const a of parts[i]!) for (const b of parts[j]!) expect(Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r, `${i} on ${j}`).toBeGreaterThan(0);
  });

  // A year of sections is over 60 islands: too many for a phone's sheet to keep more than this.
  if (isl.length > 60) return;

  it('keeps them on the sheet, clear of the title and the controls, and big enough to tap', () => {
    for (const p of parts.flat()) {
      expect(p.x - p.r).toBeGreaterThanOrEqual(plan.sea.x);
      expect(p.x + p.r).toBeLessThanOrEqual(plan.sea.x + plan.sea.w);
      expect(p.y - p.r).toBeGreaterThanOrEqual(plan.titleY + plan.titleH);
      expect(p.y + p.r).toBeLessThanOrEqual(plan.sea.y + plan.sea.h);
      expect(hitsCircle(bar, { ...p, r: p.r - 0.01 })).toBe(false);
    }
    for (const d of plan.discs) expect(d.r).toBeGreaterThanOrEqual(16);
  });

  it('gives names room of their own, or puts them on their own island', () => {
    plan.spots.forEach((spot, i) => {
      // The corners of a name's box are empty.
      const inset = spot.h * 0.15;
      const b = { x: spot.x + inset, y: spot.y + inset, w: spot.w - inset * 2, h: spot.h - inset * 2 };
      if (plan.named === null) expect(Math.abs(b.x + b.w / 2 - plan.discs[i]!.x)).toBeLessThan(1);
      else parts.forEach((ps, j) => j !== i && ps.forEach((p) => expect(hitsCircle(b, p), `name ${i} on island ${j}`).toBe(false)));
    });
  });

  it('keeps every island roughly in its direction from the main one', () => {
    for (let i = 1; i < isl.length; i++) {
      const true_ = Math.atan2(isl[i]!.z - isl[0]!.z, isl[i]!.x - isl[0]!.x);
      const drawn = Math.atan2(plan.discs[i]!.y - plan.discs[0]!.y, plan.discs[i]!.x - plan.discs[0]!.x);
      expect(Math.abs(wrap(true_ - drawn)), `island ${i}`).toBeLessThan(Math.PI / 3);
    }
  });

  it('shows a child on the island they stand on, and at sea off every island', () => {
    isl.forEach((c, i) => {
      const d = plan.discs[i]!;
      for (let a = 0; a < 6; a++) {
        const on = plan.at(c.x + Math.cos(a) * c.radius * 0.9, c.z + Math.sin(a) * c.radius * 0.9);
        expect(Math.hypot(on.x - d.x, on.y - d.y)).toBeCloseTo(d.r * 0.9, 3);
        const rim = plan.at(c.x + Math.cos(a) * (c.radius + 0.01), c.z + Math.sin(a) * (c.radius + 0.01));
        expect(Math.hypot(rim.x - d.x, rim.y - d.y) - d.r).toBeLessThan(1);
      }
    });
    for (let x = -450; x <= 450; x += 30)
      for (let z = -450; z <= 450; z += 30) {
        if (isl.some((c) => Math.hypot(c.x - x, c.z - z) <= c.radius)) continue;
        const p = plan.at(x, z);
        for (const d of plan.discs) expect(Math.hypot(p.x - d.x, p.y - d.y)).toBeGreaterThan(d.r - 0.01);
      }
  });

  it('draws treasures and sights off every island, port and name, and off each other', () => {
    const r = 12 * u;
    const at = markSpots(isl.flatMap((c) => [plan.at(c.x, c.z + c.radius + 25), plan.at(c.x * 0.5 + 9, c.z * 0.5)]).slice(0, 12), r, parts.flat(), [...plan.spots, bar], plan.sea);
    at.forEach((p, i) => {
      for (const d of parts.flat()) expect(Math.hypot(p.x - d.x, p.y - d.y)).toBeGreaterThanOrEqual(d.r + r);
      for (const b of plan.spots) expect(hitsCircle(b, { ...p, r })).toBe(false);
      for (const q of at.slice(0, i)) expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThanOrEqual(r * 2);
    });
  });

  it('gives a tap on an island or its port to that island', () => {
    const hits = plan.discs.map((d, i) => ({ x: d.x, y: d.y, r: d.r * 1.1, port: parts[i]![1]!, i }));
    hits.forEach((h) => {
      expect(hitAt(hits, h.x, h.y)?.i).toBe(h.i);
      expect(hitAt(hits, h.port.x, h.port.y)?.i).toBe(h.i);
      for (let a = 0; a < 6; a++) expect(hitAt(hits, h.x + Math.cos(a) * h.r * 0.9, h.y + Math.sin(a) * h.r * 0.9)?.i).toBe(h.i);
    });
  });
});

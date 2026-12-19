import { describe, expect, it } from 'vitest';
import { chartWay, type Pt } from '../../src/sea/chart-plan';

// Course 90 on the live 5.2 chart at 1366 × 768 (T2808): its islands as drawn (px).
const DRAWN = [{"x": 562.86, "y": 346.38, "r": 41.66, "badge": {"x": 613.81, "y": 362.8}, "out": {"x": 0.9518, "y": 0.3067}}, {"x": 736.3, "y": 402.27, "r": 41.66, "badge": {"x": 685.35, "y": 385.85}, "out": {"x": -0.9518, "y": -0.3067}}, {"x": 670.33, "y": 493.54, "r": 41.66, "badge": {"x": 638.76, "y": 450.31}, "out": {"x": -0.5898, "y": -0.8076}}, {"x": 563.31, "y": 528.6, "r": 41.66, "badge": {"x": 563.18, "y": 475.07}, "out": {"x": -0.0024, "y": -1.0}}, {"x": 445.95, "y": 491.48, "r": 41.66, "badge": {"x": 479.53, "y": 449.8}, "out": {"x": 0.6274, "y": -0.7787}}, {"x": 433.7, "y": 217.84, "r": 41.66, "badge": {"x": 471.64, "y": 255.6}, "out": {"x": 0.7088, "y": 0.7054}}, {"x": 533.92, "y": 166.47, "r": 41.66, "badge": {"x": 542.42, "y": 219.32}, "out": {"x": 0.1588, "y": 0.9873}}, {"x": 634.91, "y": 183.5, "r": 41.66, "badge": {"x": 613.25, "y": 232.45}, "out": {"x": -0.4045, "y": 0.9145}}, {"x": 706.69, "y": 241.34, "r": 41.66, "badge": {"x": 663.46, "y": 272.91}, "out": {"x": -0.8076, "y": 0.5898}}];
const U = 1.1;
const GAP = 7.15 + 1.5 * U;
const ISLES = DRAWN.map((d) => ({ x: d.x, y: d.y + d.r * 0.1, r: d.r }));
const way = (start: Pt, b: number, leave?: Pt): Pt[] => chartWay(start, ISLES, b, { badge: DRAWN[b]!.badge, out: DRAWN[b]!.out, gap: GAP, lead: 16 * U }, leave);

/** Fails unless `pts` ends at island b's badge, keeps off every drawn island and closes on its end at every point from `from`. */
function clean(pts: readonly Pt[], b: number, tag: string, from = 1): void {
  const e = DRAWN[b]!;
  const last = pts[pts.length - 1]!;
  tag = `${tag}: ${JSON.stringify(pts.map((p) => [Math.round(p.x), Math.round(p.y)]))}`;
  expect(Math.hypot(last.x - (e.badge.x + e.out.x * GAP), last.y - (e.badge.y + e.out.y * GAP)), tag).toBeLessThan(0.01);
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i - 1]!;
    const q = pts[i]!;
    if (i > from) expect(Math.hypot(q.x - last.x, q.y - last.y), `${tag} backtracks at ${i}`).toBeLessThan(Math.hypot(p.x - last.x, p.y - last.y));
    for (let s = 0; s <= 20; s++) {
      const x = p.x + ((q.x - p.x) * s) / 20;
      const y = p.y + ((q.y - p.y) * s) / 20;
      for (const d of DRAWN) expect(Math.hypot(x - d.x, y - (d.y + d.r * 0.1)), `${tag} crosses an island`).toBeGreaterThan(d.r);
    }
  }
}

describe('the chart guide line (T2808)', () => {
  it('from every port to every other ends at the target badge, never enters a drawn island and never doubles back', () => {
    for (let a = 0; a < DRAWN.length; a++) for (let b = 0; b < DRAWN.length; b++) if (a !== b) clean(way(DRAWN[a]!.badge, b, DRAWN[a]!.out), b, `${a} -> ${b}`, 1);
  });
});

describe('the chart guide line afloat (T2808)', () => {
  it('rounds the target island when the boat is behind it, and ends at its badge', () => {
    const e = DRAWN[1]!;
    const behind = { x: e.x - e.out.x * e.r * 1.6, y: e.y - e.out.y * e.r * 1.6 };
    const pts = way(behind, 1);
    clean(pts, 1, 'behind 1', 0);
    expect(pts.length).toBeGreaterThan(3);
  });
});

describe('the chart guide line out of a port (T2808)', () => {
  it('leaves straight when the way clears the island, out along the slip first when it would cross it', () => {
    const out = (a: number): Pt => ({ x: DRAWN[a]!.badge.x + DRAWN[a]!.out.x * (GAP + 16 * U), y: DRAWN[a]!.badge.y + DRAWN[a]!.out.y * (GAP + 16 * U) });
    const has = (pts: readonly Pt[], p: Pt) => pts.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 0.01);
    expect(has(way(DRAWN[0]!.badge, 7, DRAWN[0]!.out), out(0))).toBe(false);
    expect(has(way(DRAWN[0]!.badge, 4, DRAWN[0]!.out), out(0))).toBe(true);
  });
});

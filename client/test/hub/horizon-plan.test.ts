import { describe, expect, it } from 'vitest';
import { ARC, laneClear, plan, segmentDistance } from '../../src/hub/horizon-plan';
import { HUB_ISLAND_R, HUB_WORLD } from '../../src/hub/hub-layout';
import { harbours, portSites } from '../../src/sea/ports';
import { SeaLayout } from '../../src/sea/sea-layout';
import { IslandLayout } from '../../src/world/island-layout';
import { CAMPUS } from '../../src/world/look';

const mouth = { x: 12, z: -40, yaw: 0.7 };
const courses = (n: number) => Array.from({ length: n }, (_, i) => ({ id: 900 + i * 3 }));
const COUNTS = [1, 2, 6, 10, 11, 21, 34, 35, 68, 100];

/** An arch's reach on the water (m). */
const ISLET_R = 4;

describe('horizon-plan', () => {
  for (const n of COUNTS) {
    it(`lays ${n} course${n > 1 ? 's' : ''} on the horizon`, () => {
      const slots = plan(courses(n), mouth);
      expect(slots).toHaveLength(n);
      const keys = new Set(slots.map((s) => `${s.row}:${s.bearing.toFixed(6)}`));
      expect(keys.size).toBe(n);
      for (const s of slots) {
        expect(Math.abs(s.bearing)).toBeLessThanOrEqual(ARC / 2 + 1e-9);
        expect(s.row).toBeLessThan(3);
        expect(Math.hypot(s.x - mouth.x, s.z - mouth.z)).toBeLessThanOrEqual(220 + 1e-6);
      }
      let near = Infinity;
      for (const a of slots) for (const b of slots) if (a !== b) near = Math.min(near, Math.hypot(a.x - b.x, a.z - b.z));
      if (n > 1) expect(near).toBeGreaterThanOrEqual(20);
      expect(slots.map((s) => s.course)).toEqual(courses(n).map((c) => c.id));
      for (let r = 0; r < 3; r++) {
        const row = slots.filter((s) => s.row === r).map((s) => s.bearing);
        expect(row).toEqual([...row].sort((a, b) => a - b));
      }
      expect(plan(courses(n), mouth)).toEqual(slots);
    });
  }

  it('stands one course straight out to sea', () => {
    const [s] = plan(courses(1), mouth);
    expect(s!.bearing).toBe(0);
    expect(s!.x).toBeCloseTo(mouth.x + Math.sin(mouth.yaw) * 160);
    expect(s!.z).toBeCloseTo(mouth.z + Math.cos(mouth.yaw) * 160);
  });

  it('spreads up to 21 courses over 150°, centred', () => {
    for (const n of [6, 10, 21]) {
      const slots = plan(courses(n), mouth);
      expect(slots[0]!.bearing).toBeCloseTo((-75 * Math.PI) / 180);
      expect(slots[n - 1]!.bearing).toBeCloseTo((75 * Math.PI) / 180);
    }
  });

  it('puts the first course on the left (right of the bow on screen is +bearing)', () => {
    const slots = plan(courses(2), mouth);
    const right = { x: -Math.cos(mouth.yaw), z: Math.sin(mouth.yaw) };
    const side = (s: { x: number; z: number }) => (s.x - mouth.x) * right.x + (s.z - mouth.z) * right.z;
    expect(side(slots[0]!)).toBeLessThan(0);
    expect(side(slots[1]!)).toBeGreaterThan(0);
  });

  it('uses 3 rows at 100 courses, 30 m apart', () => {
    const rows = [0, 1, 2].map((r) => plan(courses(100), mouth).filter((s) => s.row === r));
    expect(rows.map((r) => r.length)).toEqual([34, 33, 33]);
    expect(rows.map((r) => r[0]!.distance)).toEqual([160, 190, 220]);
  });

  it('clears the lane to every pick at 100 courses, 8 m of water either side', () => {
    const slots = plan(courses(100), mouth);
    for (const p of slots) {
      const low = new Set(laneClear(slots, p.course, mouth));
      expect(low.has(p.course)).toBe(false);
      for (const s of slots) {
        if (s === p || low.has(s.course)) continue;
        expect(segmentDistance(s, mouth, p) - ISLET_R).toBeGreaterThanOrEqual(8);
      }
    }
  });

  it('lowers nothing for an unknown pick, and only lane neighbours otherwise', () => {
    const slots = plan(courses(100), mouth);
    expect(laneClear(slots, -1, mouth)).toEqual([]);
    const front = slots.find((s) => s.row === 0)!;
    expect(laneClear(slots, front.course, mouth).length).toBeLessThan(4);
  });

  it("stands every placeholder in open water past the hub island's coast", () => {
    const layout = new SeaLayout(new IslandLayout({ ...CAMPUS.size, hubRadius: HUB_ISLAND_R })).layout(HUB_WORLD);
    const home = harbours(layout, portSites(layout))[0]!;
    const island = layout.hubs[0]!;
    for (const n of COUNTS) for (const s of plan(courses(n), home.mouth)) expect(Math.hypot(s.x - island.x, s.z - island.z) - ISLET_R).toBeGreaterThan(HUB_ISLAND_R + 90);
  });
});

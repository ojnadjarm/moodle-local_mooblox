import { describe, expect, it } from 'vitest';
import { plan as horizon } from '../../src/hub/horizon-plan';
import { courseArc, FAR, hidden, plan } from '../../src/sea/far-isles-plan';
import { isleGeometry } from '../../src/sea/far-isles';

const DEG = Math.PI / 180;
const mouth = { x: 12, z: -40, yaw: 0.7 };
/** Smallest angle between two yaws (rad). */
const gap = (a: number, b: number): number => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
const courses = (n: number) => Array.from({ length: n }, (_, i) => ({ id: 100 + i }));

describe('far isles plan (LD)', () => {
  it('lays 16 isles, the same for the same seed', () => {
    const a = plan();
    expect(a).toHaveLength(16);
    expect(plan()).toEqual(a);
    expect(plan(7)).toEqual(plan(7));
    expect(plan(7)).not.toEqual(a);
  });

  it('keeps an isle within 15° of every heading', () => {
    for (const seed of [undefined, 1, 2, 99]) {
      const isles = plan(seed);
      for (let h = 0; h < 360; h++) expect(isles.some((i) => gap(i.yaw, h * DEG) <= 15 * DEG), `seed ${seed} heading ${h}`).toBe(true);
    }
  });

  it('stands every isle 360-460 m out, 40-90 m wide and 12-30 m tall', () => {
    for (const i of plan()) {
      expect(i.distance).toBeGreaterThanOrEqual(360);
      expect(i.distance).toBeLessThanOrEqual(460);
      expect(i.width).toBeGreaterThanOrEqual(40);
      expect(i.width).toBeLessThanOrEqual(90);
      expect(i.height).toBeGreaterThanOrEqual(12);
      expect(i.height).toBeLessThanOrEqual(30);
    }
    expect(FAR.min).toBe(360);
  });

  it('leaves no isle inside the hub course arc ± 10° (1, 10, 34, 100 courses)', () => {
    const isles = plan();
    for (const n of [1, 10, 34, 100]) {
      const slots = horizon(courses(n), mouth);
      const offs = slots.map((s) => Math.atan2(Math.sin(Math.atan2(s.x - mouth.x, s.z - mouth.z) - mouth.yaw), Math.cos(Math.atan2(s.x - mouth.x, s.z - mouth.z) - mouth.yaw)));
      const lo = Math.min(...offs) - 10 * DEG;
      const hi = Math.max(...offs) + 10 * DEG;
      const off = new Set(hidden(isles, courseArc(slots, mouth), null));
      const shown = isles.filter((i) => !off.has(i.id));
      for (const i of shown) {
        const o = Math.atan2(Math.sin(i.yaw - mouth.yaw), Math.cos(i.yaw - mouth.yaw));
        expect(o < lo || o > hi, `n ${n} isle ${i.id}`).toBe(true);
      }
      expect(shown.length, `n ${n}`).toBeGreaterThan(0);
    }
  });

  it('lowers every isle within 15° of a raised placeholder and no other', () => {
    const isles = plan();
    for (let r = 0; r < 360; r += 7) {
      const off = new Set(hidden(isles, null, r * DEG));
      for (const i of isles) expect(off.has(i.id), `raised ${r} isle ${i.id}`).toBe(gap(i.yaw, r * DEG) < 15 * DEG);
    }
    expect(hidden(isles, null, null)).toEqual([]);
  });

  it('draws one isle in at most 120 triangles (16 in at most 1,920)', () => {
    const g = isleGeometry();
    const tris = (g.index ? g.index.count : g.getAttribute('position').count) / 3;
    expect(tris * 16).toBeLessThanOrEqual(1920);
    g.dispose();
  });
});

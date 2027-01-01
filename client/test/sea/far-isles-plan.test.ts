import { describe, expect, it } from 'vitest';
import { plan as horizon } from '../../src/hub/horizon-plan';
import { centre, covers, HALF, HORIZON, sectorOf, settle, TALL, type Far, type Spot } from '../../src/sea/far-isles-plan';
import { FAR_KINDS, farGeometry, type FarKind } from '../../src/sea/far-shapes';

const DEG = Math.PI / 180;
const mouth = { x: 12, z: -40, yaw: 0.7 };
const gap = (a: number, b: number): number => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
const arches = (n: number) => horizon(Array.from({ length: n }, (_, i) => ({ id: 100 + i })), mouth);
const isSight = (f: Far): boolean => f.kind !== 'range' && f.kind !== 'balloon';
const spot = (f: Far, at: Spot): Spot => ({ x: at.x + Math.sin(f.yaw) * f.distance, z: at.z + Math.cos(f.yaw) * f.distance });
const halfOf = (f: Far, d = f.distance): number => Math.atan2(HALF[f.kind] * f.scale, d);

describe('the horizon', () => {
  it('has something within 15 degrees of every heading, never the same sight twice side by side', () => {
    const sights = HORIZON.filter(isSight).sort((a, b) => a.yaw - b.yaw);
    for (let h = 0; h < 360; h++) expect(sights.some((s) => gap(s.yaw, h * DEG) <= 15 * DEG), `heading ${h}`).toBe(true);
    sights.forEach((s, i) => expect(s.kind).not.toBe(sights[(i + 1) % sights.length]!.kind));
  });

  it('knows how wide each shape is and keeps the whole horizon light', () => {
    let total = 0;
    for (const kind of Object.keys(FAR_KINDS) as FarKind[]) {
      const g = farGeometry(kind);
      g.computeBoundingBox();
      const b = g.boundingBox!;
      expect(Math.max(-b.min.x, b.max.x), kind).toBeLessThanOrEqual(HALF[kind]);
      expect(b.max.y, kind).toBeLessThanOrEqual(TALL);
      total += (g.getAttribute('position').count / 3) * HORIZON.filter((f) => f.kind === kind).length;
      g.dispose();
    }
    expect(total).toBeLessThanOrEqual(20_000);
  });

  it('keeps every sight clear of the arches, from the harbour mouth and from the town behind it', () => {
    const town = { x: mouth.x - Math.sin(mouth.yaw) * 40, z: mouth.z - Math.cos(mouth.yaw) * 40 };
    for (const n of [1, 2, 3, 5, 8, 10]) {
      const slots = arches(n);
      const placed = settle(HORIZON, slots, mouth).filter((f): f is Far => f !== null);
      for (const f of placed.filter(isSight)) {
        const s = spot(f, mouth);
        for (const eye of [mouth, town]) {
          const d = Math.hypot(s.x - eye.x, s.z - eye.z);
          for (const a of slots) {
            const arch = sectorOf(a, eye);
            expect(gap(Math.atan2(s.x - eye.x, s.z - eye.z), arch.yaw), `${n} arches, ${f.kind}`).toBeGreaterThan(arch.half + halfOf(f, d) - 2.5 * DEG);
          }
        }
      }
    }
  });

  it('fills the gaps between a few arches, and leaves no sight on top of another', () => {
    const inView = (n: number): number => settle(HORIZON, arches(n), mouth).filter((f) => f && isSight(f) && gap(f.yaw, mouth.yaw) < 45 * DEG).length;
    expect(inView(3)).toBeGreaterThanOrEqual(2);
    for (const n of [3, 6]) {
      const sights = settle(HORIZON, arches(n), mouth).filter((f): f is Far => f !== null && isSight(f));
      sights.forEach((a, i) => sights.slice(i + 1).forEach((b) => {
        if (HORIZON.includes(a) && HORIZON.includes(b)) return;
        expect(gap(a.yaw, b.yaw), `${n} arches, ${a.kind} x ${b.kind}`).toBeGreaterThan(halfOf(a) + halfOf(b));
      }));
    }
    expect(settle(HORIZON, [], mouth)).toEqual(HORIZON);
  });

  it('sees a sight behind a raised arch, and lets ridges and balloons be', () => {
    const at = { x: 0, z: 0 };
    for (const f of HORIZON) {
      const arch = { x: Math.sin(f.yaw) * 160, z: Math.cos(f.yaw) * 160 };
      expect(covers(f, [sectorOf(arch, at)])).toBe(isSight(f));
      expect(covers(f, [sectorOf({ x: -arch.x, z: -arch.z }, at)])).toBe(false);
    }
  });

  it('stands still round a harbour until the boat is 60 m out, and follows the boat at sea', () => {
    expect(centre(mouth, { x: mouth.x + 50, z: mouth.z })).toEqual({ x: mouth.x, z: mouth.z });
    expect(centre(mouth, { x: mouth.x + 200, z: mouth.z }).x).toBeCloseTo(mouth.x + 140);
    expect(centre(null, { x: 5, z: 6 })).toEqual({ x: 5, z: 6 });
  });
});

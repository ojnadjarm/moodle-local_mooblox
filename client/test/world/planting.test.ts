import { describe, expect, it } from 'vitest';
import { parseShape, shapeWorld } from '../../src/domain/course-shape';
import { quayBack, quayHalf } from '../../src/world/quay-edge';
import { plantZone, STRIDE, type Meadow } from '../../src/world/planting';
import { seaWorld } from '../helpers/sea-world';

const grown = (shape: string): Meadow[] => seaWorld(shapeWorld(300, parseShape(shape))).designed.districts.flatMap((d) => d.meadows ?? []);
const all = grown('1,2,5,7,12');
const meadows = all.filter((m) => m.lawn === 'section');
const off = (x: number, z: number, s: { ax: number; az: number; bx: number; bz: number }): number => {
  const [dx, dz] = [s.bx - s.ax, s.bz - s.az];
  const t = Math.min(1, Math.max(0, ((x - s.ax) * dx + (z - s.az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - s.ax - dx * t, z - s.az - dz * t);
};

const plantsOf = (m: Meadow) => plantZone(m).flatMap((c) => [c.grass, c.flowers]).flatMap((a) => Array.from({ length: a.length / STRIDE }, (_, i) => [a[i * STRIDE]!, a[i * STRIDE + 1]!] as const));

describe('the planting of a section island', () => {
  it('keeps off walks, slabs, activities, water, the bridge, trunks and the port\'s paving', () => {
    expect(meadows).toHaveLength(5);
    for (const m of meadows) {
      const plants = plantsOf(m);
      expect(plants.length).toBeGreaterThan(500);
      const [ux, uz] = [(m.gate.x - m.x) / m.radius, (m.gate.z - m.z) / m.radius];
      const paved = (x: number, z: number) => Math.abs((x - m.x) * uz - (z - m.z) * ux) < quayHalf(false) && (x - m.x) * ux + (z - m.z) * uz > m.radius + quayBack(m.radius, quayHalf(false));
      const bad = plants.filter(([x, z]) =>
        paved(x, z) || [...m.walks, ...m.slabs].some((s) => off(x, z, s) < 1.3) || m.plots.some((p) => Math.hypot(p.x - x, p.z - z) < 2.5) || off(x, z, m.bridge!) < 2
        || m.water.some((w) => Math.hypot(w.x - x, w.z - z) < w.r + 0.2) || m.trunks.some((t) => Math.hypot(t.x - x, t.z - z) < 0.3));
      expect(bad).toEqual([]);
    }
  });

  it('is the same from the build worker as on the page', () => {
    for (const m of all) expect(plantZone(structuredClone(m))).toEqual(plantZone(m));
  });
});

describe('the planting of a plaza island', () => {
  it('grows on the lawn, on the shelf and in the planters, and keeps off walks, buildings and slabs', () => {
    for (const shape of ['1,2,5,7,12', '14x3']) {
      const plazas = grown(shape).filter((m) => m.lawn !== 'section');
      expect(plazas.filter((m) => m.lawn === 'plaza').length).toBeGreaterThan(shape === '14x3' ? 1 : 0);
      expect(plazas.some((m) => typeof m.lawn === 'object' && m.lawn)).toBe(true);
      expect(plazas.some((m) => m.lawn === null)).toBe(true);
      for (const m of plazas) {
        const plants = plantsOf(m);
        expect(plants.length).toBeGreaterThan(20);
        const bad = plants.filter(([x, z]) => m.walks.some((s) => off(x, z, s) < (s.half ?? 1.3)) || m.slabs.some((s) => off(x, z, s) < 1.3) || m.stones.some((o) => Math.hypot(o.x - x, o.z - z) < o.r));
        expect(bad).toEqual([]);
      }
    }
  });
});

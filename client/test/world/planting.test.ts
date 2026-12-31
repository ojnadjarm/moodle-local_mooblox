import { describe, expect, it } from 'vitest';
import { parseShape, shapeWorld } from '../../src/domain/course-shape';
import { quayBack, quayHalf } from '../../src/sea/ports';
import { plantZone, STRIDE } from '../../src/world/planting';
import { seaWorld } from '../helpers/sea-world';

const meadows = seaWorld(shapeWorld(300, parseShape('1,2,5,7,12'))).designed.districts.flatMap((d) => (d.meadow ? [d.meadow] : []));
const off = (x: number, z: number, s: { ax: number; az: number; bx: number; bz: number }): number => {
  const [dx, dz] = [s.bx - s.ax, s.bz - s.az];
  const t = Math.min(1, Math.max(0, ((x - s.ax) * dx + (z - s.az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - s.ax - dx * t, z - s.az - dz * t);
};

describe('the planting of a section island', () => {
  it('keeps off walks, slabs, activities, water, the bridge, trunks and the port\'s paving', () => {
    expect(meadows).toHaveLength(5);
    for (const m of meadows) {
      const plants = plantZone(m).flatMap((c) => [c.grass, c.flowers]).flatMap((a) => Array.from({ length: a.length / STRIDE }, (_, i) => [a[i * STRIDE]!, a[i * STRIDE + 1]!] as const));
      expect(plants.length).toBeGreaterThan(500);
      const [ux, uz] = [(m.gate.x - m.x) / m.radius, (m.gate.z - m.z) / m.radius];
      const paved = (x: number, z: number) => Math.abs((x - m.x) * uz - (z - m.z) * ux) < quayHalf(false) && (x - m.x) * ux + (z - m.z) * uz > m.radius + quayBack(m.radius, quayHalf(false));
      const bad = plants.filter(([x, z]) =>
        paved(x, z) || [...m.walks, ...m.slabs].some((s) => off(x, z, s) < 1.3) || m.plots.some((p) => Math.hypot(p.x - x, p.z - z) < 2.5) || off(x, z, m.bridge) < 2
        || m.water.some((w) => Math.hypot(w.x - x, w.z - z) < w.r + 0.2) || m.trunks.some((t) => Math.hypot(t.x - x, t.z - z) < 0.3));
      expect(bad).toEqual([]);
    }
  });

  it('is the same from the build worker as on the page', () => {
    for (const m of meadows) expect(plantZone(structuredClone(m))).toEqual(plantZone(m));
  });
});

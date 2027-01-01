import { describe, expect, it } from 'vitest';
import { parseShape, shapeWorld } from '../../../src/domain/course-shape';
import { courseDressing, courseThemes } from '../../../src/sea/course-dressing';
import { PortPlan } from '../../../src/sea/port-plan';
import { inAnyHarbour } from '../../../src/sea/sea-dressing';
import { SeaLayout } from '../../../src/sea/sea-layout';
import { denPoint, HOME } from '../../../src/world/fauna/den';
import { segmentDistance, IslandLayout } from '../../../src/world/island-layout';
import { CAMPUS } from '../../../src/world/look';

const SHAPES = ['8x6', '3,4,8,14,12,10', '1,2,5,9,20,7', '0,6,16,11,13,15'];

describe('every section island has a den', () => {
  for (const shape of SHAPES) {
    it(`${shape}: on open lawn off walks, activities, water and props, or in the clear water of the whales' bay`, () => {
      const world = shapeWorld(7, parseShape(shape));
      const layout = new SeaLayout(new IslandLayout(CAMPUS.size)).layout(world);
      const plan = new PortPlan(layout);
      const d = courseDressing(world, layout, [...layout.hubs, ...layout.zones], plan, courseThemes(world, layout), true);
      const missing = layout.zones.filter((z) => !d.dens!.some((n) => Math.hypot(n.x - z.x, n.z - z.z) < z.radius + 16));
      expect(missing.map((z) => z.plots.length)).toEqual([]);
      for (const n of d.dens!) {
        if (n.kind === 'whale') {
          for (let a = 0; a < 6.3; a += 0.5) expect(inAnyHarbour(plan.ports, n.x + Math.cos(a) * n.r, n.z + Math.sin(a) * n.r)).toBe(false);
          continue;
        }
        const home = denPoint(n, 0, -n.r * HOME.back);
        for (const s of d.paths) expect(segmentDistance(n.x, n.z, s)).toBeGreaterThan(n.r + 1.1);
        for (const z of layout.zones) for (const p of z.plots) expect(Math.hypot(p.x - n.x, p.z - n.z)).toBeGreaterThan(n.r + 3);
        for (const s of d.streams!) for (const w of s.water) expect(Math.hypot(w.x - n.x, w.z - n.z)).toBeGreaterThan(n.r + w.r);
        for (const o of d.obstacles) if (Math.hypot(o.x - home.x, o.z - home.z) > 0.01) expect(Math.hypot(o.x - n.x, o.z - n.z)).toBeGreaterThan(n.r + o.r);
        // The child is never walked into a corner: the den's home stands off the walks too.
        for (const s of d.paths) expect(segmentDistance(home.x, home.z, s)).toBeGreaterThan(HOME.r[n.kind] + 1.1);
      }
    });
  }
});

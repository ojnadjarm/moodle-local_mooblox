import { describe, expect, it } from 'vitest';
import { parseShape, shapeWorld } from '../../src/domain/course-shape';
import { seaWorld } from '../helpers/sea-world';
import { pathPoints, SIGHT_IDS, wayStops } from '../../src/world/path-stops';
import { recipe, WAYSIDE } from '../../src/world/recipes';
import { seededRandom } from '../../src/world/random';

describe('wayside stops', () => {
  it('points run along each segment with a unit left normal, trimmed at both ends', () => {
    const pts = pathPoints([{ ax: 0, az: 0, bx: 10, bz: 0 }], 2, 1);
    expect(pts.map((p) => p.x)).toEqual([1, 3, 5, 7, 9]);
    for (const p of pts) expect([p.nx, p.nz]).toEqual([-0, 1]);
  });

  it('places a stop wherever no sight stands within the spacing, and skips points it cannot place', () => {
    const pts = pathPoints([{ ax: 0, az: 0, bx: 60, bz: 0 }], 1);
    const stops = wayStops(pts, [{ x: 0, z: 0 }], 11, (p) => (p.x > 30 && p.x < 36 ? null : { x: p.x, z: 3 }));
    expect(stops.map((s) => s.x)).toEqual([11, 22, 36, 47, 58]);
  });

  it('every stop holds one sight walkers visit, and sets every yaw (no draws from the world stream)', () => {
    for (const kind of WAYSIDE) {
      for (let seed = 1; seed < 20; seed++) {
        const r = recipe(kind, seededRandom(seed));
        expect(r.items.filter((i) => SIGHT_IDS.has(i.id) && i.solid && !i.detail)).toHaveLength(1);
        expect(r.patch).toBeUndefined();
        for (const i of r.items) expect(i.yaw).toBeDefined();
      }
    }
  });

  let signs = 0;
  for (const [name, w] of [['14x6', shapeWorld(146, parseShape('14x6'))], ['8x12', shapeWorld(812, parseShape('8x12'))]] as const) {
    it(`${name}: the walks of the further plazas carry stops, at most 1 in 5 sights has no other within 24 m (stroll reach)`, () => {
      const { layout, dressing: d } = seaWorld(w);
      const sights = d.districts.slice(1, layout.hubs.length).flatMap((x) => x.placements.filter((p) => SIGHT_IDS.has(p.id)));
      signs += sights.filter((p) => p.id === 'nature/sign').length;
      for (const x of d.districts.slice(1, layout.hubs.length)) expect(x.placements.some((p) => SIGHT_IDS.has(p.id))).toBe(true);
      const lonely = sights.filter((s) => !sights.some((o) => o !== s && Math.hypot(o.x - s.x, o.z - s.z) < 24));
      expect(lonely.length).toBeLessThanOrEqual(Math.ceil(sights.length * 0.2));
    }, 30_000);
  }

  it('some of them are signs', () => expect(signs).toBeGreaterThan(0));
});

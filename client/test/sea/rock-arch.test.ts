import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import e2e from '../fixtures/get_world_e2e90.json';
import { shapeWorld } from '../../src/domain/course-shape';
import { toWorld } from '../../src/domain/mapper';
import type { WorldData } from '../../src/domain/types';
import { TYPES } from '../../src/sea/boat-look';
import { boatGeometry, moverGeometries, PLANS, sailGeometry } from '../../src/sea/boat-model';
import { boatAt, sail, Sail } from '../../src/sea/boat-motion';
import { courseDressing, courseThemes } from '../../src/sea/course-dressing';
import { laneEnds, layFinds } from '../../src/sea/pickups';
import { PortPlan } from '../../src/sea/port-plan';
import { seaRoute } from '../../src/sea/ports';
import { SeaLayout } from '../../src/sea/sea-layout';
import { ARCH_HULL, placeSights } from '../../src/sea/sights';
import { IslandLayout } from '../../src/world/island-layout';
import { BOAT } from '../../src/sea/boat-planks';
import { CAMPUS } from '../../src/world/look';
import { seededRandom } from '../../src/world/random';
import { ARCH_FEET, rockArch } from '../../src/world/stones';

type P = readonly [number, number, number];
const corners = (g: BufferGeometry, [x, y, z]: P = [0, 0, 0]): P[] => {
  const p = g.getAttribute('position');
  return Array.from({ length: p.count }, (_, i) => [p.getX(i) + x, p.getY(i) + y, p.getZ(i) + z]);
};
/** Every corner of a boat of each type with all its extras. */
const boats = TYPES.map((type) => {
  const { geometry, panes } = boatGeometry({ type, front: 'dragon', lanterns: true, bunting: true, petbed: true, puffs: true });
  const wing = sailGeometry(type, true);
  return { type, at: [...corners(geometry), ...(panes ? corners(panes) : []), ...(wing.roles.length ? corners(wing.geometry, [0, 0, BOAT.mastZ]) : []), ...(wing.print ? corners(wing.print, [0, 0, BOAT.mastZ]) : []), ...moverGeometries(type).flatMap((m, i) => corners(m.geometry, PLANS[type].movers![i]!.at))] };
});
const stone = corners(rockArch(CAMPUS.palette));
/** How far the boat's middle may be off the arch's. */
const aside = Math.min(...ARCH_FEET.pillars.map((p) => Math.abs(p.x) - p.r)) - ARCH_HULL.off;
/** A hop and a crest (m). */
const LIFT = 1.9;

describe('the rock arch', () => {
  it('counts as wide and long as the widest boat and the longest', () => {
    const out = boats.flatMap(({ type, at }) => at.filter(([x, , z]) => Math.hypot(x, Math.max(0, Math.abs(z) - ARCH_HULL.ends)) > ARCH_HULL.off).map((p) => `${type} ${p.map((n) => n.toFixed(2))}`));
    expect(out).toEqual([]);
  });

  it('is as solid as it is drawn: no stone a boat could reach outside its circles', () => {
    const feet = [...ARCH_FEET.pillars, ...ARCH_FEET.stones];
    expect(stone.filter(([x, y, z]) => y < 7 && !feet.some((f) => Math.hypot(x - f.x, z - f.z) <= f.r)).map((p) => p.map((n) => n.toFixed(2)).join())).toEqual([]);
  });

  it('leaves room over every boat, on a hop and a crest too, wherever in it the boat is', () => {
    expect(aside).toBeGreaterThan(4);
    const low = boats.flatMap(({ type, at }) => [-aside, -aside / 2, 0, aside / 2, aside].filter((off) => at.some(([x, y]) => stone.some(([sx, sy]) => Math.abs(sx - x - off) < 0.4 && sy > 7 && sy < y + LIFT))).map((off) => `${type} ${off.toFixed(1)} m off the middle`));
    expect(low).toEqual([]);
  });

  const COURSES: [string, WorldData][] = [['course 90', toWorld(e2e)], ['12 sections', shapeWorld(476, Array<number>(12).fill(10))], ['24 sections', shapeWorld(476, Array<number>(24).fill(10))]];
  it.each(COURSES)('is sailed through by a loose hand on %s, from both sides, and never touched', (_, world) => {
    const layout = new SeaLayout(new IslandLayout(CAMPUS.size)).layout(world);
    const circles = [...layout.hubs, ...layout.zones];
    const plan = new PortPlan(layout);
    const { ports } = plan;
    const lanes = laneEnds(layout).map(([from, to]) => ({ points: seaRoute(ports[from]!.mouth, ports[to]!.mouth, circles, ports), sectionId: to, cmid: null }));
    const islets = courseDressing(world, layout, circles, plan, courseThemes(world, layout), true).islets!;
    const { list, hulls } = placeSights(lanes, { islands: circles, ports, taken: [...islets, ...layFinds(lanes, world.courseId).map(({ x, z }) => ({ x, z, radius: 3 }))] });
    const solids = [...circles.map((c) => ({ ...c, radius: c.radius + Sail.shore })), ...ports.flatMap((h) => h.solids), ...hulls, ...islets.map((c) => ({ ...c, radius: c.radius + 1 }))];
    const rand = seededRandom(7);
    const arches = list.filter((s) => s.name === 'Rock Arch');
    expect(arches.length).toBeGreaterThan(1);
    const touched: string[] = [];
    for (const a of arches) {
      for (let n = 0; n < 40; n++) {
        const yaw = a.yaw + (n % 2) * Math.PI;
        const [dx, dz] = [Math.sin(yaw), Math.cos(yaw)];
        const off = (rand() - 0.5) * 12;
        const s = boatAt(a.x - dx * 24 + dz * off, a.z - dz * 24 - dx * off, yaw + (rand() - 0.5));
        s.speed = Sail.cruise;
        const ev = { hopped: false, landed: 0, bumped: false };
        // It steers for a spot up to 2 m off the middle, a third of a radian wrong one way or the other.
        const to = (rand() - 0.5) * 4;
        let wrong = 0;
        for (let t = 0; t < 8 && (s.x - a.x) * dx + (s.z - a.z) * dz < 16; t += 1 / 30) {
          if (Math.round(t * 30) % 12 === 0) wrong = (rand() - 0.5) * 0.66;
          const on = (s.x - a.x) * dx + (s.z - a.z) * dz;
          const aim = (on < -4 ? Math.atan2(a.x + dz * to - s.x, a.z - dx * to - s.z) : yaw) + wrong;
          const was = { x: s.x, z: s.z };
          sail(s, Math.sin(aim), Math.cos(aim), false, false, 1 / 30, solids, ev);
          if (Math.abs(Math.hypot(s.x - was.x, s.z - was.z) - s.speed / 30) > 1e-3) touched.push(`arch at ${a.x.toFixed(0)},${a.z.toFixed(0)}, run ${n}, ${on.toFixed(0)} m along`);
        }
      }
    }
    expect([...new Set(touched)]).toEqual([]);
  }, 60_000);
});

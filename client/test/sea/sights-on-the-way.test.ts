import { describe, expect, it } from 'vitest';
import e2e from '../fixtures/get_world_e2e90.json';
import { shapeWorld } from '../../src/domain/course-shape';
import { toWorld } from '../../src/domain/mapper';
import type { WorldData } from '../../src/domain/types';
import { boatAt, sail, Sail } from '../../src/sea/boat-motion';
import { castOffGlide, glideAt } from '../../src/sea/harbour';
import { courseDressing, courseThemes } from '../../src/sea/course-dressing';
import { laneEnds, layFinds } from '../../src/sea/pickups';
import { PortPlan } from '../../src/sea/port-plan';
import { inBasin, seaRoute } from '../../src/sea/ports';
import { SeaLayout } from '../../src/sea/sea-layout';
import { placeSights } from '../../src/sea/sights';
import { planVoyage, seaWay, steerVoyage } from '../../src/sea/voyage';
import { rounded, SEA, spaced } from '../../src/sea/way';
import { IslandLayout } from '../../src/world/island-layout';
import { CAMPUS } from '../../src/world/look';

const sea = new SeaLayout(new IslandLayout(CAMPUS.size));
/** Each course with the trips looked at: one in `every`. */
const COURSES: [string, WorldData, number][] = [
  ['course 90', toWorld(e2e), 1],
  ['12 sections', shapeWorld(476, Array<number>(12).fill(10)), 2],
  ['24 sections', shapeWorld(476, Array<number>(24).fill(10)), 7],
  ['24 full sections', shapeWorld(90, Array<number>(24).fill(14)), 11],
  ['24 lopsided sections', shapeWorld(77, Array.from({ length: 24 }, (_, i) => ((i * 7) % 23) + 1)), 11],
];

describe.each(COURSES)('the sights and islets at sea of %s', (_, world, every) => {
  const layout = sea.layout(world);
  const circles = [...layout.hubs, ...layout.zones];
  const plan = new PortPlan(layout);
  const { ports } = plan;
  const lanes = laneEnds(layout).map(([from, to]) => ({ points: seaRoute(ports[from]!.mouth, ports[to]!.mouth, circles, ports), sectionId: to, cmid: null }));
  const islets = courseDressing(world, layout, circles, plan, courseThemes(world, layout), true).islets!;
  const sights = placeSights(lanes, { islands: circles, ports, taken: [...islets, ...layFinds(lanes, world.courseId).map(({ x, z }) => ({ x, z, radius: 3 }))] });
  const hull = sights.hulls;
  const rocks = [...sights.rounds, ...islets];
  const all = [...hull, ...islets.map((c) => ({ ...c, radius: c.radius + 1 }))];
  const solids = [...circles.map((c) => ({ x: c.x, z: c.z, radius: c.radius + Sail.shore })), ...ports.flatMap((h) => h.solids), ...hull];
  const trips = ports.flatMap((_, a) => ports.flatMap((_, b) => (a === b ? [] : [[a, b] as const]))).filter((_, i) => i % every === 0);

  it('stand on no island and in no harbour or its way in', () => {
    const wrong = sights.rounds.flatMap((c, i) => {
      const on = circles.some((o) => Math.hypot(o.x - c.x, o.z - c.z) < o.radius + c.radius);
      const within = ports.some((h) => inBasin(h, c.x, c.z) || [0, 7, 14].some((d) => Math.hypot(h.mouth.x + Math.sin(h.yaw) * d - c.x, h.mouth.z + Math.cos(h.yaw) * d - c.z) < c.radius + 6));
      return on || within ? [`${i} ${sights.list[i]!.name}`] : [];
    });
    expect(wrong).toEqual([]);
  });

  it('are passed clean by the boat that sails itself, from port to port', () => {
    const wrong: string[] = [];
    for (const [a, b] of trips) {
      const out = castOffGlide(ports[a]!);
      const end = glideAt(out, out.duration);
      const s = boatAt(end.x, end.z, end.yaw);
      s.speed = 4;
      const v = planVoyage(ports[a]!.mouth, ports[b]!, circles, ports, rocks);
      const ev = { hopped: false, landed: 0, bumped: false };
      let touched = false;
      let docked = false;
      for (let t = 0; t < 40 && !docked; t += 1 / 30) {
        const aim = steerVoyage(v, s.x, s.z);
        docked = aim.dock;
        touched ||= all.some((c) => Math.hypot(s.x - c.x, s.z - c.z) < c.radius + 0.05);
        sail(s, aim.x, aim.z, aim.boost, false, v.warp / 30, solids, ev);
      }
      if (touched || !docked) wrong.push(`${a} to ${b}: ${docked ? 'touched' : 'never there'}`);
    }
    expect(wrong).toEqual([]);
  }, 60_000);

  it('never hold a boat that sets out right beside one, whatever way it points', () => {
    const wrong: string[] = [];
    for (const [i, c] of hull.entries()) {
      for (let k = 0; k < 6; k++) {
        const [at, yaw] = [k * 1.05 + i, k * 2.3];
        const s = boatAt(c.x + Math.sin(at) * (c.radius + 4), c.z + Math.cos(at) * (c.radius + 4), yaw);
        if (solids.some((o) => Math.hypot(s.x - o.x, s.z - o.z) < o.radius + 1) || circles.some((o) => Math.hypot(s.x - o.x, s.z - o.z) < o.radius + 62)) continue;
        const to = (i + k) % ports.length;
        const v = planVoyage(s, ports[to]!, circles, ports, rocks);
        const ev = { hopped: false, landed: 0, bumped: false };
        let slow = 0;
        let docked = false;
        for (let t = 0; t < 40 && !docked; t += 1 / 30) {
          const aim = steerVoyage(v, s.x, s.z);
          docked = aim.dock;
          sail(s, aim.x, aim.z, aim.boost, false, v.warp / 30, solids, ev);
          if (t > 3 && s.speed < 3) slow += 1 / 30;
        }
        // A turn on the spot takes a second or two.
        if (!docked || slow > 2) wrong.push(`sight ${i}, from ${at.toFixed(1)} pointing ${yaw.toFixed(1)} to ${to}: ${slow.toFixed(1)} s`);
      }
    }
    expect(wrong).toEqual([]);
  }, 60_000);

  it('are passed clean by the way painted on the sea, as far as the harbours', () => {
    const wrong = trips.filter(([a, b]) => spaced(rounded(seaWay(ports[a]!.mouth, ports[b]!, circles, ports, rocks), SEA.round), SEA.step).some((p) => !ports.some((h) => inBasin(h, p.x, p.z)) && all.some((c) => Math.hypot(p.x - c.x, p.z - c.z) < c.radius)));
    expect(wrong).toEqual([]);
  }, 60_000);
});

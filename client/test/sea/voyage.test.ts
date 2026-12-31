import { describe, expect, it } from 'vitest';
import e2e from '../fixtures/get_world_e2e90.json';
import { toWorld } from '../../src/domain/mapper';
import { boatAt, Sail, sail } from '../../src/sea/boat-motion';
import { castOffGlide, glideAt } from '../../src/sea/harbour';
import { harbours, portPoint, portSites } from '../../src/sea/ports';
import { SeaLayout } from '../../src/sea/sea-layout';
import { planVoyage, steerVoyage } from '../../src/sea/voyage';
import { IslandLayout } from '../../src/world/island-layout';
import { headlandSolids } from '../../src/world/land';
import { zoneFrame } from '../../src/world/land-plan';
import { CAMPUS } from '../../src/world/look';

const layout = new SeaLayout(new IslandLayout(CAMPUS.size)).layout(toWorld(e2e));
const circles = [...layout.hubs, ...layout.zones];
const ports = harbours(layout, portSites(layout));
const solids = [...circles.map((c) => ({ x: c.x, z: c.z, radius: c.radius + Sail.shore })), ...layout.zones.flatMap((z) => headlandSolids(zoneFrame(z), Sail.shore)), ...ports.flatMap((h) => h.solids)];

/** Casts off port `a` and sails on autopilot to port `b` until docking starts: seconds taken, shore bumps. */
function voyage(a: number, b: number): { seconds: number; bumps: number; docked: boolean } {
  const glide = castOffGlide(ports[a]!);
  const end = glideAt(glide, glide.duration);
  const s = boatAt(end.x, end.z, end.yaw);
  s.speed = 4;
  const v = planVoyage(s, ports[b]!, circles, ports);
  const ev = { hopped: false, landed: 0, bumped: false };
  const dt = 1 / 30;
  let bumps = 0;
  for (let t = 0; t < 120; t += dt) {
    const aim = steerVoyage(v, s.x, s.z);
    if (aim.dock) return { seconds: glide.duration + t, bumps, docked: true };
    sail(s, aim.x, aim.z, aim.boost, false, dt * v.warp, solids, ev);
    if (ev.bumped) bumps++;
  }
  return { seconds: Infinity, bumps, docked: false };
}

describe('Go there voyages on course 90', () => {
  it.each(ports.map((_, a) => a))('sail from port %i to every other port without running aground, in under 20 s', (a) => {
    for (let b = 0; b < ports.length; b++) {
      if (b === a) continue;
      const r = voyage(a, b);
      expect(r.docked, `${a} -> ${b}`).toBe(true);
      expect(r.bumps, `${a} -> ${b}`).toBe(0);
      expect(r.seconds, `${a} -> ${b}`).toBeLessThan(20);
    }
  });

  it('leave a walled port from anywhere within it by its mouth, touching nothing', () => {
    const h = ports[1]!;
    let tried = 0;
    for (let u = 25; u <= 38; u += 4) {
      for (let v = -12; v <= 12; v += 6) {
        for (const turn of [0, 1.6, Math.PI, -1.6]) {
          const p = portPoint(h, u, v);
          if (h.solids.some((c) => Math.hypot(p.x - c.x, p.z - c.z) < c.radius)) continue;
          const s = boatAt(p.x, p.z, h.yaw + turn);
          const trip = planVoyage(s, ports[3]!, circles, ports);
          const ev = { hopped: false, landed: 0, bumped: false };
          let bumps = 0;
          let docked = false;
          for (let t = 0; t < 60 && !docked; t += 1 / 30) {
            const aim = steerVoyage(trip, s.x, s.z);
            docked = aim.dock;
            sail(s, aim.x, aim.z, aim.boost, false, 1 / 30, solids, ev);
            if (ev.bumped) bumps++;
          }
          tried++;
          expect(docked, `u ${u} v ${v} turn ${turn}`).toBe(true);
          expect(bumps, `u ${u} v ${v} turn ${turn}`).toBe(0);
        }
      }
    }
    expect(tried).toBeGreaterThan(50);
  });
});

import { describe, expect, it } from 'vitest';
import { plan } from '../../src/hub/horizon-plan';
import { hubIsland } from '../../src/hub/hub-island';
import { coastIn, shoreDiscs } from '../../src/hub/hub-island-plan';
import { HUB_WORLD } from '../../src/hub/hub-layout';
import { boatAt, Sail, sail } from '../../src/sea/boat-motion';
import { dockDistance } from '../../src/sea/dock-reach';
import { castOffGlide, dockRun, glideAt, type Glide } from '../../src/sea/harbour';
import { harbours, LAGOON, portPoint, portSites } from '../../src/sea/ports';
import { SeaLayout } from '../../src/sea/sea-layout';
import { planVoyageTo, steerVoyage } from '../../src/sea/voyage';
import { withHome } from '../../src/world/coast';
import { IslandLayout } from '../../src/world/island-layout';
import { CAMPUS } from '../../src/world/look';

const home = hubIsland();
const round = new SeaLayout(new IslandLayout({ ...CAMPUS.size, hubRadius: home.radius })).layout(HUB_WORLD);
const ports = harbours(round, portSites(round));
const port = ports[0]!;
const layout = withHome(round, home.shape(port));
const shore = shoreDiscs().map((d) => ({ ...portPoint(port, d.u, d.v), radius: d.r + Sail.shore }));
const solids = [...shore, ...port.solids];
/** Metres a boat at (x, z) has left to what it must keep off, past the graze the docking allows. */
const room = (x: number, z: number): number => Math.min(...solids.map((c) => Math.hypot(x - c.x, z - c.z) - c.radius));
const least = (g: Glide): number => {
  let low = Infinity;
  for (let t = 0; t <= g.duration; t += 0.05) {
    const p = glideAt(g, t);
    low = Math.min(low, room(p.x, p.z));
  }
  return low;
};

/** Spots all over the lagoon and before its mouth where a boat has room, but the nook between the quay and the landing. */
const spots = (() => {
  const out: { x: number; z: number; u: number; v: number }[] = [];
  for (let u = 6; u <= 78; u += 6) for (let v = -36; v <= 36; v += 6) {
    const p = portPoint(port, u, v);
    if (room(p.x, p.z) > 0 && !(u === 6 && v === -12)) out.push({ ...p, u, v });
  }
  return out;
})();

describe('the lagoon of the hub', () => {
  it('is open water from the berth to the mouth, wide enough to turn in', () => {
    for (let u = 24; u <= LAGOON.u; u += 2) expect(coastIn({ u, v: 0 }), `u ${u}`).toBeLessThan(-14);
  });

  it('docks from anywhere in it and before it, touching nothing', () => {
    for (const s of spots.filter((q) => dockDistance(port, q.x, q.z) <= 0)) for (const turn of [0, 1.6, Math.PI, -1.6]) {
      const g = dockRun({ x: s.x, z: s.z, yaw: port.yaw + turn }, 8, port);
      expect(least(g), `${s.u},${s.v} turn ${turn}`).toBeGreaterThan(-1.3);
      const end = glideAt(g, g.duration);
      expect(Math.hypot(end.x - port.berth.x, end.z - port.berth.z)).toBeLessThan(1e-6);
    }
  });

  it('casts off and ends in open water, touching nothing', () => {
    const g = castOffGlide(port);
    expect(least(g)).toBeGreaterThan(-0.1);
  });

  it('sails from anywhere in it to every course arch, touching nothing', () => {
    const arches = plan(Array.from({ length: 10 }, (_, i) => ({ id: i + 1 })), port.mouth);
    for (const s of spots.filter((q) => q.u % 12 === 0)) for (const a of arches) {
      const b = boatAt(s.x, s.z, port.yaw);
      const v = planVoyageTo(b, a, 14, [layout.hubs[0]!], ports);
      const ev = { hopped: false, landed: 0, bumped: false };
      let bumps = 0;
      let t = 0;
      for (; t < 90; t += 1 / 30) {
        const aim = steerVoyage(v, b.x, b.z);
        if (Math.hypot(b.x - a.x, b.z - a.z) < 20) break;
        sail(b, aim.x, aim.z, aim.boost, false, v.warp / 30, solids, ev);
        if (ev.bumped) bumps++;
      }
      expect(t, `${s.u},${s.v} to ${a.course}`).toBeLessThan(90);
      expect(bumps, `${s.u},${s.v} to ${a.course}`).toBe(0);
    }
  });
});

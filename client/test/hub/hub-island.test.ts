import { describe, expect, it } from 'vitest';
import { clearGround as clearDressing } from '../../src/sea/sea-dressing';
import { toPort } from '../../src/sea/harbour';
import { harbours, portSites } from '../../src/sea/ports';
import { SeaLayout } from '../../src/sea/sea-layout';
import { clearGround, FIXTURES, HALL_R, HUB_ISLAND_R, HUB_WORLD, hubSpots, SHOPS } from '../../src/hub/hub-layout';
import { groundY, onIsland, PLAZA } from '../../src/hub/hub-island-plan';
import { MOTION } from '../../src/player/motion';
import { IslandLayout } from '../../src/world/island-layout';
import { CAMPUS } from '../../src/world/look';
import type { Dressing } from '../../src/world/dressing';

const layout = new SeaLayout(new IslandLayout({ ...CAMPUS.size, hubRadius: HUB_ISLAND_R })).layout(HUB_WORLD);
const ports = harbours(layout, portSites(layout));
const port = ports[0]!;
const spots = hubSpots(port);
const all = [spots.board, spots.tailor, spots.boatyard, spots.hall, spots.logo, spots.globe, ...spots.treasury];
const local = (s: { x: number; z: number }) => toPort(port, s.x, s.z);

describe('the hub island', () => {
  it('is one island with one port, its rim on the hub reach', () => {
    expect(layout.hubs.length + layout.zones.length).toBe(1);
    expect(ports).toHaveLength(1);
    expect(layout.hubs[0]!.radius).toBe(HUB_ISLAND_R);
  });

  it('stands every fixture on the island, behind the quay', () => {
    for (const s of all) {
      // T2764: the board stands on the promenade at the quay's side, nearer the coast than the town.
      expect(onIsland(local(s), s === spots.board ? 0 : 2)).toBe(true);
      expect(local(s).u).toBeLessThan(-1.2);
    }
  });

  it('keeps the walk from the quay to the globe free', () => {
    for (const s of all.filter((x) => x !== spots.globe && x !== spots.hall && x !== spots.logo)) {
      const q = local(s);
      if (q.u > PLAZA.u) expect(Math.abs(q.v)).toBeGreaterThan(3);
    }
    expect(local(spots.globe).v).toBeCloseTo(0);
  });

  it('puts the departure board under 10 s of walking from the quay start', () => {
    const q = local(spots.board);
    expect(Math.hypot(q.u + 0.6, q.v + 2.4) / MOTION.walkSpeed).toBeLessThan(10);
  });

  it('stands the logo gateway on the hill and the town fixtures on level 0', () => {
    expect(groundY(local(spots.logo))).toBeGreaterThan(0);
    for (const s of all.filter((x) => x !== spots.logo)) expect(groundY(local(s))).toBe(0);
  });

  it('gives each fixture its own ground', () => {
    const own = [spots.board, spots.tailor, spots.boatyard, spots.logo, spots.globe];
    for (const [i, a] of own.entries()) for (const b of [...own.slice(i + 1), ...spots.treasury]) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(3);
    for (const s of all.filter((x) => x !== spots.hall)) expect(Math.hypot(s.x - spots.hall.x, s.z - spots.hall.z)).toBeGreaterThan(HALL_R + 1);
  });

  it("clears the designer's props off each fixture's ground", () => {
    const circles = clearGround(port);
    const shops = Object.values(SHOPS).reduce((n, s) => n + s.discs.length + 1, 0);
    expect(circles).toHaveLength(Object.keys(FIXTURES).length - 2 + FIXTURES.treasury.length + 2 + shops);
    for (const s of all.filter((x) => x !== spots.logo)) expect(circles.some((c) => Math.hypot(s.x - c.x, s.z - c.z) < 0.01)).toBe(true);
    const at = (x: number, z: number) => ({ x, z, id: 'tree', yaw: 0, scale: 1 });
    const d = { districts: [{ placements: [at(spots.board.x, spots.board.z), at(0, 0)] }], life: [{ x: spots.hall.x, z: spots.hall.z }, { x: 1, z: 1 }] } as unknown as Dressing;
    const kept = clearDressing(d, circles);
    expect(kept.districts[0]!.placements).toEqual([at(0, 0)]);
    expect(kept.life).toEqual([{ x: 1, z: 1 }]);
  });
});

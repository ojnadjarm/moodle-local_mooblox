import { describe, expect, it } from 'vitest';
import { clearGround as clearDressing } from '../../src/sea/sea-dressing';
import { toPort } from '../../src/sea/harbour';
import { harbours, portSites } from '../../src/sea/ports';
import { SeaLayout } from '../../src/sea/sea-layout';
import { clearGround, FIXTURES, HALL_R, HUB_WORLD, hubSpots } from '../../src/hub/hub-layout';
import { IslandLayout } from '../../src/world/island-layout';
import { CAMPUS } from '../../src/world/look';
import type { Dressing } from '../../src/world/dressing';

const layout = new SeaLayout(new IslandLayout(CAMPUS.size)).layout(HUB_WORLD);
const ports = harbours(layout, portSites(layout));
const port = ports[0]!;
const spots = hubSpots(port);
const all = [spots.board, spots.tailor, spots.boatyard, spots.hall, spots.logo, ...spots.treasury];

describe('the hub island', () => {
  it('is one island with one port', () => {
    expect(layout.hubs.length + layout.zones.length).toBe(1);
    expect(ports).toHaveLength(1);
  });

  it('stands every fixture on the island, behind the quay', () => {
    const island = layout.hubs[0]!;
    for (const s of all) {
      expect(Math.hypot(s.x - island.x, s.z - island.z)).toBeLessThan(island.radius - 2);
      expect(toPort(port, s.x, s.z).u).toBeLessThan(-1.2);
    }
  });

  it('keeps the avenue free but for the logo gateway over it', () => {
    for (const s of all.filter((x) => x !== spots.logo)) expect(Math.abs(toPort(port, s.x, s.z).v)).toBeGreaterThan(3.5);
    expect(toPort(port, spots.logo.x, spots.logo.z).v).toBeCloseTo(0);
  });

  it('gives each fixture its own ground', () => {
    const own = [spots.board, spots.tailor, spots.boatyard, spots.logo];
    for (const [i, a] of own.entries()) for (const b of [...own.slice(i + 1), ...spots.treasury]) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(3);
    for (const s of all.filter((x) => x !== spots.hall)) expect(Math.hypot(s.x - spots.hall.x, s.z - spots.hall.z)).toBeGreaterThan(HALL_R + 1);
  });

  it("clears the designer's props off each fixture's ground", () => {
    const circles = clearGround(port);
    expect(circles).toHaveLength(Object.keys(FIXTURES).length - 2 + FIXTURES.treasury.length + 2);
    for (const s of all.filter((x) => x !== spots.logo)) expect(circles.some((c) => Math.hypot(s.x - c.x, s.z - c.z) < 0.01)).toBe(true);
    const at = (x: number, z: number) => ({ x, z, id: 'tree', yaw: 0, scale: 1 });
    const d = { districts: [{ placements: [at(spots.board.x, spots.board.z), at(0, 0)] }], life: [{ x: spots.hall.x, z: spots.hall.z }, { x: 1, z: 1 }] } as unknown as Dressing;
    const kept = clearDressing(d, circles);
    expect(kept.districts[0]!.placements).toEqual([at(0, 0)]);
    expect(kept.life).toEqual([{ x: 1, z: 1 }]);
  });
});

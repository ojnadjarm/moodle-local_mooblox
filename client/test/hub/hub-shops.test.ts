import { describe, expect, it } from 'vitest';
import { departureRoute } from '../../src/sea/ashore';
import { harbours, portPoint, portSites } from '../../src/sea/ports';
import { SeaLayout } from '../../src/sea/sea-layout';
import { toPort } from '../../src/sea/harbour';
import { hubIsland } from '../../src/hub/hub-island';
import { groundY, onIsland, PLAZA, STREETS, STREET_HALF, type UV } from '../../src/hub/hub-island-plan';
import { FIXTURES, HOUSES, HUB_ISLAND_R, HUB_WORLD, hubSpots, SHOPS, shopDiscs, shopDoor } from '../../src/hub/hub-layout';
import { kettleFar, storyFar, weatherFar, harbourParts, kettle, SIGNS, sliceUp, storyHouse, weatherHouse } from '../../src/hub/hub-houses';
import type { ShopParts } from '../../src/hub/hub-shops';
import { machineFar, masterTailorParts, sewingMachine } from '../../src/world/trades/sewing-machine';
import { masterBuilderParts, shipFar, shipYard } from '../../src/world/trades/ship-yard';
import { theatreFar, theatreParts } from '../../src/hub/hub-theatre';
import { anglerFar, wharfFar, anglerHut, wharfParts } from '../../src/hub/hub-wharf';
import { IslandLayout } from '../../src/world/island-layout';
import { CAMPUS } from '../../src/world/look';
import { WalkGrid } from '../../src/world/walk-grid';

const home = hubIsland();
const layout = new SeaLayout(new IslandLayout({ ...CAMPUS.size, hubRadius: HUB_ISLAND_R })).layout(HUB_WORLD);
const port = harbours(layout, portSites(layout))[0]!;
const town = home.design(layout, port, CAMPUS.palette);
const spots = hubSpots(port);
const shops = Object.entries(SHOPS);
const parts: Record<string, ShopParts> = { boatyard: shipYard(CAMPUS.palette), tailor: sewingMachine(CAMPUS.palette) };
const built = [...shops, ...Object.entries(HOUSES)];
Object.assign(parts, { story: storyHouse(CAMPUS.palette), weather: weatherHouse(CAMPUS.palette), kettle: kettle(CAMPUS.palette) });
const segment = (q: UV, a: UV, b: UV): number => {
  const du = b.u - a.u;
  const dv = b.v - a.v;
  const t = Math.max(0, Math.min(1, ((q.u - a.u) * du + (q.v - a.v) * dv) / (du * du + dv * dv)));
  return Math.hypot(q.u - a.u - du * t, q.v - a.v - dv * t);
};

describe('the hub shops (T2809)', () => {
  it('flank the harbour square, one each side of the walk in, mirrored, fronts to the kids coming up from the quay (T2810)', () => {
    const { boatyard, tailor } = SHOPS;
    expect(boatyard.v).toBeGreaterThan(0);
    expect(tailor.v).toBeLessThan(0);
    expect(Math.abs(boatyard.u - tailor.u)).toBeLessThan(0.5);
    expect(Math.abs(boatyard.v + tailor.v)).toBeLessThan(0.5);
    expect(Math.abs(boatyard.turn + tailor.turn)).toBeLessThan(0.05);
    for (const [, s] of shops) {
      expect(Object.values(HOUSES).some((h) => Math.hypot(h.u - s.u, h.v - s.v) < 8)).toBe(false);
      // From the gate (u -2) the shop is in front, within 70° of the walk in, and under 22 m away; its front turns to the quay and the walk.
      const gate = { u: -2, v: 0 };
      expect(Math.abs(Math.atan2(s.v - gate.v, -(s.u - gate.u)))).toBeLessThan((70 * Math.PI) / 180);
      expect(Math.hypot(s.u - gate.u, s.v - gate.v)).toBeLessThan(22);
      expect(Math.cos(s.turn)).toBeGreaterThan(0.5);
      expect(Math.sign(Math.sin(s.turn))).toBe(-Math.sign(s.v));
    }
  });

  it('keeps each footprint on level island ground, off the plaza, the streets, the other fixtures and each other', () => {
    const others = [FIXTURES.board, ...FIXTURES.treasury, FIXTURES.hall, FIXTURES.globe];
    const all = built.map(([id, s]) => [id, shopDiscs(s)] as const);
    for (const [id, discs] of all) {
      for (const d of discs) {
        expect(onIsland(d, d.r * 0.5), `${id} on the island`).toBe(true);
        expect(groundY(d)).toBe(0);
        expect(Math.hypot(d.u - PLAZA.u, d.v - PLAZA.v), `${id} off the plaza`).toBeGreaterThan(PLAZA.r + d.r - 0.6);
        for (const [a, b] of STREETS) expect(segment(d, a, b), `${id} off the streets`).toBeGreaterThan(STREET_HALF + d.r - 0.3);
        for (const o of others) expect(Math.hypot(d.u - o.u, d.v - o.v)).toBeGreaterThan(o.clear + d.r);
        for (const [other, theirs] of all) if (other !== id) for (const e of theirs) expect(Math.hypot(d.u - e.u, d.v - e.v), `${id} apart from ${other}`).toBeGreaterThan(d.r + e.r + 1.2);
      }
    }
  });

  it('covers every standing solid part below the eaves with its footprint discs', () => {
    for (const [id, s] of built) {
      const pos = parts[id]!.solid.flatMap((g) => Array.from(g.getAttribute('position').array));
      for (let i = 0; i < pos.length; i += 3) {
        // Floors, the slip and the step are walked on; only what stands up between 0.3 m and the eaves must be covered.
        if (pos[i + 1]! > 2.8 || pos[i + 1]! <= 0.3) continue;
        const [x, z] = [pos[i]!, pos[i + 2]!];
        expect(s.discs.some(([dx, dz, r]) => Math.hypot(x - dx, z - dz) <= r + 0.3), `${id} vertex ${x.toFixed(2)},${z.toFixed(2)}`).toBe(true);
      }
    }
  });

  it('stays light: at most 2k triangles a house, 1k for all that moves on the three', () => {
    const count = (g: readonly { getAttribute(name: 'position'): { count: number } }[]): number => g.reduce((n, x) => n + x.getAttribute('position').count / 3, 0);
    for (const id of Object.keys(HOUSES)) expect(count([...parts[id]!.solid, ...parts[id]!.trim]), id).toBeLessThan(2000);
    expect(count(harbourParts().map((p) => p.geometry))).toBeLessThan(1000);
    const [wharf, hut, stage] = [wharfParts(CAMPUS.palette), anglerHut(CAMPUS.palette), theatreParts(CAMPUS.palette)];
    for (const [id, g] of Object.entries({ wharf: [...wharf.solid, ...wharf.trim], hut: [...hut.solid, ...hut.trim, ...hut.lure], theatre: [...stage.solid, ...stage.trim, ...stage.banners, stage.shell, stage.lining] })) expect(count(g), id).toBeLessThan(2600);
  });

  it('has a far version of each big thing, under 650 triangles', () => {
    const count = (g: readonly { getAttribute(name: 'position'): { count: number } }[]): number => g.reduce((n, x) => n + x.getAttribute('position').count / 3, 0);
    const p = CAMPUS.palette;
    const hut = anglerFar(p);
    for (const [id, g] of Object.entries({ story: storyFar(p), weather: weatherFar(p), kettle: kettleFar(p), wharf: wharfFar(p), hut: [...hut.body, ...hut.lure], theatre: theatreFar(p), ship: shipFar(p), machine: machineFar(p) })) expect(count(g), id).toBeLessThan(650);
  });

  it('turns the sign of the next mood up to the pointer the short way', () => {
    SIGNS.forEach((_, k) => {
      const a = sliceUp(k, 7);
      expect(Math.abs(a - 7)).toBeLessThanOrEqual(Math.PI + 1e-9);
      expect(Math.cos((k * 2 * Math.PI) / SIGNS.length + a)).toBeCloseTo(1);
    });
  });

  it('stays light: at most 3.5k triangles a shop, 1.5k for its master and what moves', () => {
    const count = (g: readonly { getAttribute(name: 'position'): { count: number } }[]): number => g.reduce((n, x) => n + x.getAttribute('position').count / 3, 0);
    for (const made of [shipYard(CAMPUS.palette), sewingMachine(CAMPUS.palette)]) expect(count([...made.solid, ...made.trim, ...made.small])).toBeLessThan(3500);
    for (const rig of [masterBuilderParts(), masterTailorParts()]) {
      expect(count(rig.map((p) => p.geometry))).toBeLessThan(1500);
    }
  });

  it('keeps the town off the shops and leaves each door free, reached on foot and walked back to the boat', () => {
    const placements = town.districts.flatMap((d) => d.placements);
    const grid = new WalkGrid(layout, town);
    for (const [id, s] of built) {
      for (const d of shopDiscs(s)) for (const p of placements) expect(Math.hypot(toPort(port, p.x, p.z).u - d.u, toPort(port, p.x, p.z).v - d.v), `${id}: ${p.id}`).toBeGreaterThan(d.r - 0.2);
      const d0 = shopDoor(s);
      const door = id === 'tailor' ? spots.tailor : id === 'boatyard' ? spots.boatyard : portPoint(port, d0.u, d0.v);
      expect(toPort(port, door.x, door.z).u).toBeCloseTo(shopDoor(s).u);
      for (const o of town.obstacles) expect(Math.hypot(door.x - o.x, door.z - o.z), `${id} door`).toBeGreaterThan(o.r + 0.5);
      expect(grid.reachable(door.x, door.z), `${id} door reached`).toBe(true);
      const route = departureRoute(grid, port, door);
      expect(route, `${id} back to the boat`).not.toBeNull();
      expect(route!.at(-1)).toMatchObject({ x: port.step.x, z: port.step.z });
    }
  });
});

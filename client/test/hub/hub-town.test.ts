import { describe, expect, it } from 'vitest';
import { toPort } from '../../src/sea/harbour';
import { harbours, LIGHT, portPoint, portSites, WHARF } from '../../src/sea/ports';
import { SeaLayout } from '../../src/sea/sea-layout';
import { hubIsland } from '../../src/hub/hub-island';
import { BEACH, BLOSSOM, CAMP, coastIn, DOOR_HALF, DOOR_WALKS, groundY, GROVES, HEADS, hubShape, lawnIn, MAZE, onIsland, OUTLINE, PLAZA, STAGE, STREETS, STREET_HALF, TIERS, WALK, WALKS, type UV } from '../../src/hub/hub-island-plan';
import { GATES, RINGS } from '../../src/hub/hub-maze';
import { FIXTURES, HUB_WORLD } from '../../src/hub/hub-layout';
import { withHome } from '../../src/world/coast';
import { IslandLayout } from '../../src/world/island-layout';
import { kidRoute, sightsOf } from '../../src/world/life';
import { CAMPUS } from '../../src/world/look';
import { plantZone, STRIDE } from '../../src/world/planting';
import { WalkGrid } from '../../src/world/walk-grid';

const home = hubIsland();
const round = new SeaLayout(new IslandLayout({ ...CAMPUS.size, hubRadius: home.radius })).layout(HUB_WORLD);
const port = harbours(round, portSites(round))[0]!;
const layout = withHome(round, home.shape(port));
const town = home.design(layout, port, CAMPUS.palette);
const placements = town.districts.flatMap((d) => d.placements);

/** How far `q` lies from the line a-b. */
function off(q: UV, a: UV, b: UV): number {
  const [du, dv] = [b.u - a.u, b.v - a.v];
  const t = Math.max(0, Math.min(1, ((q.u - a.u) * du + (q.v - a.v) * dv) / (du * du + dv * dv)));
  return Math.hypot(q.u - a.u - du * t, q.v - a.v - dv * t);
}

const spread = (values: readonly number[]): number => Math.max(...values) - Math.min(...values);

describe('the hub island plan', () => {
  it("has a way for a strolling kid, on level ground: none stands in the dragon's lawn", () => {
    const sights = sightsOf(town, layout.hubs[0]);
    const taken = new Set<number>();
    for (let i = 0; i < 2; i++) {
      const route = kidRoute(false, i, town.paths, taken, sights, town.obstacles, 1.2, 2);
      expect(route).not.toBeNull();
      for (let k = 0; k < route!.x.length; k++) expect(groundY(toPort(port, route!.x[k]!, route!.z[k]!))).toBe(0);
    }
  });

  it('is about 131 x 100 m, all of it inside the circle the sea knows it by', () => {
    expect(spread(OUTLINE.map((q) => q.u))).toBeCloseTo(131, -1);
    expect(spread(OUTLINE.map((q) => q.v))).toBeCloseTo(100, -1);
    const { x, z, radius, outline } = hubShape(port);
    for (const p of outline!) expect(Math.hypot(p.x - x, p.z - z)).toBeLessThanOrEqual(radius);
  });

  it('meets the port at the quay and leaves the lagoon to the water', () => {
    expect(Math.abs(coastIn({ u: 0, v: 0 }))).toBeLessThan(0.5);
    expect(coastIn({ u: 15, v: 22 })).toBeLessThan(-6);
  });

  it("keeps the dragon's ground on the island, raised over the town", () => {
    TIERS.forEach((t) => {
      for (let i = 0; i < 32; i++) {
        const phi = (i / 32) * 2 * Math.PI;
        expect(onIsland({ u: t.u + Math.cos(phi) * t.r, v: t.v + Math.sin(phi) * t.r }, 2)).toBe(true);
      }
    });
    expect(groundY(TIERS[0]!)).toBeGreaterThan(1);
  });
});

describe('the hub town', () => {
  it('is one district with every model on the island', () => {
    expect(town.districts).toHaveLength(1);
    // The boulders at the beach's ends stand in the water's edge.
    for (const p of placements) expect(coastIn(toPort(port, p.x, p.z))).toBeGreaterThan(p.id.startsWith('nature/rock_') ? -3.5 : 0);
  });

  it("leaves the dragon's ground and the air over it free, no crown reaching in", () => {
    const from = (q: UV): number => Math.hypot(q.u - TIERS[0]!.u, q.v - TIERS[0]!.v);
    for (const p of placements) expect(from(toPort(port, p.x, p.z)), p.id).toBeGreaterThan(TIERS[0]!.r);
    for (const g of GROVES) expect(from(g), `${g.u},${g.v}`).toBeGreaterThan(TIERS[0]!.r + 3);
    expect(town.focus).toEqual(portPoint(port, TIERS[0]!.u, TIERS[0]!.v));
  });

  it('keeps a light on the arm for the beam to the marked course', () => {
    const q = toPort(port, port.light.x, port.light.z);
    expect([q.u, q.v].map((x) => Math.round(x * 10) / 10)).toEqual([LIGHT.u, LIGHT.v]);
    expect(onIsland(LIGHT, 1)).toBe(true);
  });

  it('builds the garden, the beach camp and the playground, no market and no kit house', () => {
    const count = (id: string) => placements.filter((p) => p.id === id).length;
    expect(placements.filter((p) => /^suburb\/|stall-red|stall-green|town\/cart|banner/.test(p.id))).toEqual([]);
    expect(count('town/stall-stool')).toBe(2);
    expect(count('nature/crops_dirtRow')).toBe(3);
    expect(count('nature/tent_smallOpen')).toBe(1);
    expect(town.hangouts.filter((h) => h.kind === 'play').length).toBeGreaterThanOrEqual(3);
  });

  it("plants its lawn and the dragon's ground, nothing on the walks, the plaza, the sand or before a door", () => {
    const { meadows } = town.districts[0]!;
    expect(meadows!.map((m) => m.y)).toEqual([0, TIERS[0]!.y]);
    const ways = [...STREETS.map((l) => [l, STREET_HALF] as const), ...DOOR_WALKS.map((l) => [l, DOOR_HALF] as const), ...WALKS.map((l) => [l, WALK.half] as const)];
    const onWay = (q: UV): boolean => ways.some(([line, half]) => line.some((a, k) => k + 1 < line.length && off(q, a, line[k + 1]!) <= half));
    for (const m of meadows!) {
      const cells = plantZone(m);
      expect(cells.length).toBeGreaterThan(0);
      const wrong: UV[] = [];
      for (const c of cells) for (let i = 0; i < c.grass.length; i += STRIDE) {
        const q = toPort(port, c.grass[i]!, c.grass[i + 1]!);
        if (groundY(q) !== m.y || lawnIn(q) <= 0 || Math.hypot(q.u - PLAZA.u, q.v - PLAZA.v) <= PLAZA.r || onWay(q)) wrong.push(q);
      }
      expect(wrong).toEqual([]);
    }
  });

  it('keeps the crowns off the streets and the view from the quay to the dragon', () => {
    for (const g of [...GROVES, BLOSSOM]) {
      for (const [a, b] of STREETS) expect(off(g, a, b)).toBeGreaterThan(STREET_HALF + 2);
      expect(off(g, { u: 0, v: 0 }, TIERS[0]!)).toBeGreaterThan(5);
    }
    expect(town.petals).toMatchObject({ y: 0 });
  });

  it('starts the kid on the quay facing the island', () => {
    const q = toPort(port, town.start.x, town.start.z);
    expect(q.u).toBeGreaterThan(-4);
    expect(Math.abs(q.v)).toBeLessThan(1);
    expect(Math.cos(town.start.face - port.yaw)).toBeCloseTo(-1);
  });
});

describe('the land beyond the town', () => {
  const grid = new WalkGrid(layout, town);
  const reach = (q: UV): boolean => {
    const w = portPoint(port, q.u, q.v);
    return grid.reachable(w.x, w.z);
  };

  it('leaves the whole width of its walks free from the town to their ends', () => {
    for (const line of WALKS) for (let k = 0; k + 1 < line.length; k++) {
      const [a, b] = [line[k]!, line[k + 1]!];
      const d = Math.hypot(b.u - a.u, b.v - a.v);
      for (const side of [-1, 0, 1]) expect(reach({ u: a.u - ((b.v - a.v) / d) * side, v: a.v + ((b.u - a.u) / d) * side }), `${a.u},${a.v} ${side}`).toBe(true);
    }
    for (const h of HEADS) expect(reach({ u: h.u - h.r * 0.52, v: h.v + h.r * 0.62 })).toBe(true);
    expect(reach({ u: CAMP.fire.u - 2.8, v: CAMP.fire.v })).toBe(true);
  });

  it('leaves the wharf free to its end, the front of its hut, the stage and the way up between the seats', () => {
    for (let u = WHARF.from + 1; u < WHARF.to - 1; u += 1) expect(reach({ u, v: WHARF.v }), `wharf ${u}`).toBe(true);
    for (const q of [{ u: WHARF.hut.u - 2, v: WHARF.v - 1.6 }, { u: WHARF.hut.u + 4, v: WHARF.v - 5 }]) expect(reach(q), `hut ${q.u},${q.v}`).toBe(true);
    for (let v = STAGE.v + 1; v < STAGE.v + 12; v += 0.5) expect(reach({ u: STAGE.u, v }), `theatre ${v}`).toBe(true);
    for (const s of town.fishing!) expect(grid.reachable(s.x, s.z)).toBe(true);
  });

  it('lets a kid walk up to every find, and into the maze by both its gates', () => {
    expect(town.finds!.map((f) => f.what).sort()).toEqual(['bottle', 'chest', 'star']);
    for (const f of town.finds!) expect(Array.from({ length: 16 }, (_, k) => (k * Math.PI) / 8).some((a) => grid.reachable(f.x + Math.cos(a) * 1.3, f.z + Math.sin(a) * 1.3)), f.what).toBe(true);
    const gate = (a: number, r: number): UV => ({ u: MAZE.u + Math.cos((a * Math.PI) / 180) * r, v: MAZE.v + Math.sin((a * Math.PI) / 180) * r });
    for (const a of GATES) for (const r of [8.6, RINGS.outer, 6.2]) expect(reach(gate(a, r)), `gate ${a} ${r}`).toBe(true);
    for (const a of [0, 84, 200, 300]) expect(reach(gate(a, RINGS.outer)), `hedge ${a}`).toBe(false);
  });

  it('lays the bottle on dry sand', () => {
    const bottle = town.finds!.find((f) => f.what === 'bottle')!;
    const q = toPort(port, bottle.x, bottle.z);
    expect(coastIn(q)).toBeGreaterThan(BEACH.shelf + 0.5);
    expect(lawnIn(q)).toBeLessThan(0);
  });

  it('has no ground cut off from the quay but slivers between footprints', () => {
    const seen = grid.reached();
    const cut = grid.grid.reduce((n, on, c) => n + (on && !seen[c] ? 1 : 0), 0);
    expect(cut * grid.cellSize ** 2).toBeLessThan(3);
  });
});

describe('the departure board (T2764)', () => {
  // The kid starts on the quay (sea.ts QUAY_START) facing the island, the camera 10 m behind.
  const kid = { u: -3, v: 0 };
  const eye = { u: 7, v: 0 };
  const b = FIXTURES.board;

  it('stands on the promenade beside the quay, in the start view of the island', () => {
    expect(onIsland(b, 0.5)).toBe(true);
    expect(Math.abs(Math.atan2(b.v - eye.v, eye.u - b.u))).toBeLessThan(0.65);
  });

  it('faces the kid at the start', () => {
    const d = Math.hypot(kid.u - b.u, kid.v - b.v);
    expect(Math.cos(b.turn) * ((kid.u - b.u) / d) + Math.sin(b.turn) * ((kid.v - b.v) / d)).toBeGreaterThan(Math.cos(0.3));
  });
});

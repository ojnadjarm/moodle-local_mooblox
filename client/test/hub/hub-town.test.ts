import { describe, expect, it } from 'vitest';
import { toPort } from '../../src/sea/harbour';
import { harbours, portSites } from '../../src/sea/ports';
import { SeaLayout } from '../../src/sea/sea-layout';
import { hubIsland } from '../../src/hub/hub-island';
import { beachDepth } from '../../src/hub/hub-island-land';
import { BLOSSOM, COAST_SEGMENTS, coastRadius, DOOR_HALF, DOOR_WALKS, fromPolar, groundY, GROVES, LIGHTHOUSE, onIsland, PLAZA, polar, STREETS, STREET_HALF, TIERS, tierRadius, type UV } from '../../src/hub/hub-island-plan';
import { FIXTURES, HUB_ISLAND_R, HUB_WORLD } from '../../src/hub/hub-layout';
import { IslandLayout } from '../../src/world/island-layout';
import { CAMPUS } from '../../src/world/look';
import { plantZone, STRIDE } from '../../src/world/planting';

const home = hubIsland();
const layout = new SeaLayout(new IslandLayout({ ...CAMPUS.size, hubRadius: home.radius })).layout(HUB_WORLD);
const port = harbours(layout, portSites(layout))[0]!;
const town = home.design(layout, port, CAMPUS.palette);
const placements = town.districts.flatMap((d) => d.placements);

/** How far `q` lies from the line a-b. */
function off(q: UV, a: UV, b: UV): number {
  const [du, dv] = [b.u - a.u, b.v - a.v];
  const t = Math.max(0, Math.min(1, ((q.u - a.u) * du + (q.v - a.v) * dv) / (du * du + dv * dv)));
  return Math.hypot(q.u - a.u - du * t, q.v - a.v - dv * t);
}

/** Shoelace area of a closed outline in the port frame. */
function area(points: readonly { u: number; v: number }[]): number {
  let a = 0;
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length]!;
    a += p.u * q.v - q.u * p.v;
  });
  return Math.abs(a) / 2;
}

/** The coast as points from the harbour axis round to the right. */
const coast = Array.from({ length: COAST_SEGMENTS }, (_, i) => (i / COAST_SEGMENTS) * 2 * Math.PI).map((a) => fromPolar(a, coastRadius(a)));

describe('the hub island plan', () => {
  it('is 1.5-2.5x the area of a course main island, inside its reach, not round', () => {
    const course = Math.PI * CAMPUS.size.hubRadius ** 2;
    const ratio = area(coast) / course;
    expect(ratio).toBeGreaterThan(1.5);
    expect(ratio).toBeLessThan(2.5);
    const radii = Array.from({ length: 360 }, (_, i) => coastRadius((i * Math.PI) / 180));
    expect(Math.max(...radii)).toBeLessThanOrEqual(HUB_ISLAND_R);
    expect(Math.min(...radii) / Math.max(...radii)).toBeLessThan(0.85);
  });

  it('meets the port at the quay: the coast is the full reach on the harbour axis', () => {
    expect(coastRadius(0)).toBeCloseTo(HUB_ISLAND_R);
  });

  it('keeps the hill terraces on the island, stepping up to the lighthouse', () => {
    TIERS.forEach((t, k) => {
      for (let i = 0; i < 32; i++) {
        const phi = (i / 32) * 2 * Math.PI;
        const r = tierRadius(k, phi);
        expect(onIsland({ u: t.u + Math.cos(phi) * r, v: t.v + Math.sin(phi) * r }, 2)).toBe(true);
      }
    });
    expect(groundY(LIGHTHOUSE)).toBe(TIERS[TIERS.length - 1]!.y);
  });
});

describe('the hub town', () => {
  it('is one district with every model on the island', () => {
    expect(town.districts).toHaveLength(1);
    for (const p of placements) expect(onIsland(toPort(port, p.x, p.z))).toBe(true);
  });

  it('raises the lighthouse over everything as the landmark seen from the sea', () => {
    const [light] = town.landmarks;
    expect(light!.top).toBeGreaterThan(20);
    for (const p of placements) expect(p.y + p.height).toBeLessThan(light!.top);
  });

  it('builds the market, the garden, the beach camp and the playground', () => {
    const count = (id: string) => placements.filter((p) => p.id === id).length;
    expect(count('town/stall-red') + count('town/stall-green')).toBe(2);
    expect(count('town/cart')).toBe(1);
    expect(count('town/banner-red') + count('town/banner-green')).toBe(2);
    expect(count('nature/crops_dirtRow')).toBe(3);
    expect(count('nature/tent_smallOpen')).toBe(1);
    expect(town.hangouts.filter((h) => h.kind === 'play').length).toBeGreaterThanOrEqual(3);
  });

  it('plants its lawn and both terraces, nothing on the walks, the plaza, the sand or before a door', () => {
    const [lawn, low, high] = town.districts[0]!.meadows!;
    expect([lawn!.y, low!.y, high!.y]).toEqual([0, TIERS[0]!.y, TIERS[1]!.y]);
    for (const m of [lawn!, low!, high!]) {
      const cells = plantZone(m);
      expect(cells.length).toBeGreaterThan(0);
      for (const c of cells) for (let i = 0; i < c.grass.length; i += STRIDE) {
        const q = toPort(port, c.grass[i]!, c.grass[i + 1]!);
        const { theta, rho } = polar(q);
        expect(groundY(q)).toBe(m.y);
        expect(rho).toBeLessThan(coastRadius(theta) - beachDepth(theta));
        expect(Math.hypot(q.u - PLAZA.u, q.v - PLAZA.v)).toBeGreaterThan(PLAZA.r);
        for (const [a, b, half] of [...STREETS.map((s) => [...s, STREET_HALF] as const), ...DOOR_WALKS.map((s) => [...s, DOOR_HALF] as const)]) expect(off(q, a, b)).toBeGreaterThan(half);
      }
    }
  });

  it('keeps the crowns off the streets and the way up from the quay to the lighthouse', () => {
    for (const g of [...GROVES, BLOSSOM]) {
      for (const [a, b] of STREETS) expect(off(g, a, b)).toBeGreaterThan(STREET_HALF + 2);
      expect(off(g, { u: 0, v: 0 }, LIGHTHOUSE)).toBeGreaterThan(5);
    }
    expect(town.petals).toMatchObject({ y: 0 });
  });

  it('starts the kid on the quay facing out to sea', () => {
    const q = toPort(port, town.start.x, town.start.z);
    expect(q.u).toBeGreaterThan(-4);
    expect(Math.abs(q.v)).toBeLessThan(1);
  });
});

describe('the departure board (T2764)', () => {
  // The kid starts on the quay (sea.ts QUAY_START) facing out to sea, the camera 10 m behind.
  const eye = { u: -10.6, v: -2.4 };
  const b = FIXTURES.board;

  it('stands on the promenade beside the quay, in the start view out to sea', () => {
    expect(onIsland(b, 0.5)).toBe(true);
    expect(Math.abs(Math.atan2(b.v - eye.v, b.u - eye.u))).toBeLessThan(0.65);
  });

  it('faces the kid at the start', () => {
    const d = Math.hypot(eye.u - b.u, eye.v - b.v);
    expect(Math.cos(b.turn) * ((eye.u - b.u) / d) + Math.sin(b.turn) * ((eye.v - b.v) / d)).toBeGreaterThan(Math.cos(0.3));
  });
});

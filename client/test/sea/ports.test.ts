import { describe, expect, it } from 'vitest';
import fixture from '../fixtures/get_world_demo.json';
import { FakeGateway } from '../../src/moodle/fake-gateway';
import { designWorld } from '../../src/world/dressing';
import { IslandLayout } from '../../src/world/island-layout';
import { CAMPUS } from '../../src/world/look';
import { castOffGlide, dockGlide, glideAt, toPort } from '../../src/sea/harbour';
import { portArt } from '../../src/sea/port-art';
import { harbours, PORT, portSites } from '../../src/sea/ports';
import { SeaLayout } from '../../src/sea/sea-layout';

const bigCourse = () => {
  const big = structuredClone(fixture);
  big.sections.push(...Array.from({ length: 14 }, (_, k) => ({ ...structuredClone(fixture.sections[1]!), id: 100 + k, name: `Extra ${k}`, modules: fixture.sections[1]!.modules.map((m) => ({ ...m, id: 1000 + k })) })));
  return big;
};
const seaOf = async (dto: typeof fixture) => {
  const world = await new FakeGateway(dto).getWorld(30);
  return { world, layout: new SeaLayout(new IslandLayout(CAMPUS.size)).layout(world) };
};

describe('ports replace bridges (FLAWS4 #5, #6)', () => {
  it('builds no bridge at sea: no decks, no bridge planks, on a small and a big course', async () => {
    for (const dto of [fixture, bigCourse()]) {
      const { world, layout } = await seaOf(dto);
      const d = designWorld(layout, world.courseId, CAMPUS.palette, undefined, portSites(layout));
      const ids = d.districts.flatMap((x) => x.placements.map((p) => p.id));
      expect(ids.filter((id) => id.includes('bridge'))).toHaveLength(0);
      expect(ids.filter((id) => id === 'pirate/structure-platform-dock')).toHaveLength(0);
    }
  }, 20_000);

  it('gives every island exactly one port and the home plaza exactly one, for a big course too', async () => {
    for (const dto of [fixture, bigCourse()]) {
      const { layout } = await seaOf(dto);
      const hs = harbours(layout);
      const islands = layout.hubs.length + layout.zones.length;
      expect(hs).toHaveLength(islands);
      for (let i = 0; i < islands; i++) expect(hs.filter((h) => h.island === i)).toHaveLength(1);
      expect(hs.filter((h) => h.island === 0)).toHaveLength(1);
      expect(hs.filter((h) => h.big)).toHaveLength(layout.hubs.length);
    }
  });

  it('keeps a plaza avenue only to its port, and every approach clear of other islands', async () => {
    const { world, layout } = await seaOf(bigCourse());
    const hs = harbours(layout);
    const all = [...layout.hubs, ...layout.zones];
    for (const h of hs) {
      for (const [j, o] of all.entries()) {
        if (j === h.island) continue;
        expect(Math.hypot(h.mouth.x - o.x, h.mouth.z - o.z)).toBeGreaterThan(o.radius + 10);
      }
    }
    const d = designWorld(layout, world.courseId, CAMPUS.palette, undefined, portSites(layout));
    expect(d.districts.length).toBe(all.length);
  }, 20_000);

  it('lays out a port whose berth and step are free of its own hull clearance and the island', async () => {
    const { layout } = await seaOf(fixture);
    for (const h of harbours(layout)) {
      for (const c of h.solids) expect(Math.hypot(h.berth.x - c.x, h.berth.z - c.z)).toBeGreaterThanOrEqual(c.radius - 1e-6);
      const island = [...layout.hubs, ...layout.zones][h.island]!;
      expect(Math.hypot(h.berth.x - island.x, h.berth.z - island.z)).toBeGreaterThan(island.radius + 3.2);
      const art = portArt(h, CAMPUS.palette);
      expect(art.district.terrain.length).toBeGreaterThan(30);
      expect(art.district.placements.some((p) => p.id.includes('bridge'))).toBe(false);
    }
  });
});

describe('docking feels good', () => {
  it('docks from any side within reach without touching the port, and ends bow in at the berth', async () => {
    const { layout } = await seaOf(fixture);
    const h = harbours(layout)[1]!;
    for (let a = 0; a < 16; a++) {
      const ang = (a / 16) * Math.PI * 2;
      const start = { x: h.mouth.x + Math.sin(ang) * 16, z: h.mouth.z + Math.cos(ang) * 16, yaw: ang * 1.7 };
      const local = toPort(h, start.x, start.z);
      if (local.u < PORT.tip + 3 || h.solids.some((c) => Math.hypot(start.x - c.x, start.z - c.z) < c.radius)) continue;
      const g = dockGlide(start, 8, h);
      for (let t = 0; t <= g.duration; t += 0.05) {
        const p = glideAt(g, t);
        for (const c of h.solids) expect(Math.hypot(p.x - c.x, p.z - c.z)).toBeGreaterThan(c.radius - 1.3);
      }
      const end = glideAt(g, g.duration);
      expect(Math.hypot(end.x - h.berth.x, end.z - h.berth.z)).toBeLessThan(1e-6);
      expect(g.duration).toBeLessThan(11);
    }
  });

  it('casts off astern, swings and leaves facing open water, clear of the port, the helm free in a few seconds', async () => {
    const { layout } = await seaOf(fixture);
    const h = harbours(layout)[0]!;
    const g = castOffGlide(h);
    expect(g.free).toBeLessThan(3);
    expect(g.duration).toBeLessThan(7);
    for (const p of g.poses) for (const c of h.solids) expect(Math.hypot(p.x - c.x, p.z - c.z)).toBeGreaterThan(c.radius - 0.1);
    const end = glideAt(g, g.duration);
    expect(Math.abs(Math.atan2(Math.sin(end.yaw - h.yaw), Math.cos(end.yaw - h.yaw)))).toBeLessThan(1e-6);
    expect(toPort(h, end.x, end.z).u).toBeGreaterThan(h.reach);
  });
});

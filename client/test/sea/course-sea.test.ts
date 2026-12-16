import { describe, expect, it } from 'vitest';
import demo from '../fixtures/get_world_demo.json';
import e2e from '../fixtures/get_world_e2e90.json';
import { parseShape, shapeWorld } from '../../src/domain/course-shape';
import { toWorld } from '../../src/domain/mapper';
import type { WorldData } from '../../src/domain/types';
import { designWorld } from '../../src/world/dressing';
import { IslandLayout } from '../../src/world/island-layout';
import { CAMPUS } from '../../src/world/look';
import { STAND_OFF } from '../../src/world/plot-route';
import { WalkGrid } from '../../src/world/walk-grid';
import { portArt } from '../../src/sea/port-art';
import { harbours, portSites } from '../../src/sea/ports';
import { seaDressing } from '../../src/sea/sea-dressing';
import { SeaLayout } from '../../src/sea/sea-layout';

/** The sea world as `startSea` lays it out for a course. */
function seaOf(world: WorldData) {
  const layout = new SeaLayout(new IslandLayout(CAMPUS.size)).layout(world);
  const circles = [...layout.hubs, ...layout.zones];
  const sites = portSites(layout);
  const ports = harbours(layout, sites);
  const designed = designWorld(layout, world.courseId, CAMPUS.palette, undefined, sites);
  const dressing = seaDressing(designed, ports.map((h) => portArt(h, CAMPUS.palette)), circles, ports);
  return { layout, circles, ports, designed, dressing };
}

const COURSES: [string, WorldData][] = [
  ['course 90 (live e2e)', toWorld(e2e)],
  ['demo', toWorld(demo)],
  ['8x12', shapeWorld(77, parseShape('8x12'))],
];

describe.each(COURSES)('the sea of %s', (_, world) => {
  const { layout, circles, ports, designed, dressing } = seaOf(world);

  it('gives every section with activities one island holding all its activities', () => {
    const ids = layout.zones.map((z) => z.sectionId);
    expect(new Set(ids).size).toBe(ids.length);
    for (const s of world.sections.filter((x) => x.activities.length > 0)) {
      const zone = layout.zones.find((z) => z.sectionId === s.id);
      expect(zone, s.name).toBeDefined();
      expect(zone!.plots.map((p) => p.activityId).sort()).toEqual(s.activities.map((a) => a.id).sort());
      for (const p of zone!.plots) expect(Math.hypot(p.x - zone!.x, p.z - zone!.z)).toBeLessThan(zone!.radius);
    }
  });

  it('builds no bridges, one port per island and one at the hub', () => {
    expect(designed.bridges).toHaveLength(0);
    expect(designed.spans).toHaveLength(0);
    expect(ports.map((h) => h.island)).toEqual(circles.map((_, i) => i));
    expect(ports.filter((h) => h.island === 0)).toHaveLength(1);
  });

  it('keeps every activity walkable from its island landing (book walks, collectibles)', () => {
    const grid = new WalkGrid(layout, dressing);
    const stranded = layout.zones.flatMap((z) => z.plots).filter((p) => !grid.reachable(p.x + Math.sin(p.facing) * STAND_OFF, p.z + Math.cos(p.facing) * STAND_OFF));
    expect(stranded.map((p) => p.activityId)).toEqual([]);
  });

  it('strands the section islands without the landings (the bridge world walked from the spawn only)', () => {
    const grid = new WalkGrid(layout, { ...dressing, landings: [] });
    expect(layout.zones.flatMap((z) => z.plots).some((p) => !grid.reachable(p.x, p.z))).toBe(true);
  });
});

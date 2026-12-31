import { describe, expect, it } from 'vitest';
import demo from '../fixtures/get_world_demo.json';
import e2e from '../fixtures/get_world_e2e90.json';
import { toWorld } from '../../src/domain/mapper';
import type { WorldData } from '../../src/domain/types';
import { designWorld } from '../../src/world/dressing';
import { HOME_R, SHOPS } from '../../src/world/home-plan';
import { fitHomeName } from '../../src/world/home-sign';
import { IslandLayout } from '../../src/world/island-layout';
import { CAMPUS } from '../../src/world/look';
import { boatHut } from '../../src/world/trades/boat-hut';
import { spoolShop } from '../../src/world/trades/spool-shop';
import { WalkGrid } from '../../src/world/walk-grid';
import { harbours, portSites } from '../../src/sea/ports';
import { SeaLayout } from '../../src/sea/sea-layout';

function homeOf(world: WorldData) {
  const layout = new SeaLayout(new IslandLayout(CAMPUS.size)).layout(world);
  const sites = portSites(layout);
  harbours(layout, sites);
  const designed = designWorld(layout, world.courseId, CAMPUS.palette, undefined, sites);
  return { layout, designed };
}

describe.each([['course 90 (live e2e)', toWorld(e2e)], ['demo', toWorld(demo)]] as const)('the course main island of %s', (_, world) => {
  const { layout, designed } = homeOf(world);
  const hub = layout.hubs[0]!;

  it('is a little bigger than before (r 22) and carries the name gateway and both small shops on it', () => {
    expect(hub.radius).toBe(HOME_R);
    expect(HOME_R).toBeGreaterThan(22);
    const home = designed.home!;
    expect(home).toBeDefined();
    for (const f of [home.arch, home.yard, home.tailor]) expect(Math.hypot(f.x - hub.x, f.z - hub.z)).toBeLessThan(hub.radius - 2);
  });

  it('keeps both shop doors walkable from the start, one each side of the walk in', () => {
    const home = designed.home!;
    const grid = new WalkGrid(layout, designed);
    expect(grid.reachable(home.yard.door.x, home.yard.door.z)).toBe(true);
    expect(grid.reachable(home.tailor.door.x, home.tailor.door.z)).toBe(true);
    const side = (p: { x: number; z: number }) => Math.sign((p.x - home.arch.x) * Math.cos(home.arch.yaw) - (p.z - home.arch.z) * Math.sin(home.arch.yaw));
    expect(side(home.yard)).toBe(-side(home.tailor));
  });
});

describe('fitHomeName', () => {
  const ctx = (): CanvasRenderingContext2D => {
    let size = 10;
    return {
      set font(f: string) { size = Number(/(\d+)px/.exec(f)![1]); },
      measureText: (t: string) => ({ width: t.length * size * 0.6 }),
    } as unknown as CanvasRenderingContext2D;
  };

  it('never cuts a name: short names stay big on one line, long ones wrap or shrink and keep every letter', () => {
    const short = fitHomeName(ctx(), 'Art', 960, 320);
    expect(short.lines).toEqual(['Art']);
    expect(short.size).toBe(124);
    for (const name of ['Introduction to Marine Biology for Year Five Explorers', 'Supercalifragilisticexpialidocious-and-even-longer-words', 'A'.repeat(200)]) {
      const fit = fitHomeName(ctx(), name, 960, 320);
      expect(fit.lines.join(' ').replace(/\s+/g, '')).toBe(name.replace(/\s+/g, ''));
      for (const line of fit.lines) expect(line.length * fit.size * 0.6).toBeLessThanOrEqual(960);
    }
  });
});

describe('the small shops', () => {
  it.each([['yard', boatHut], ['tailor', spoolShop]] as const)('%s: its discs cover all that stands on the ground', (id, build) => {
    const pos = build(CAMPUS.palette).solid.flatMap((g) => Array.from(g.getAttribute('position').array));
    for (let i = 0; i < pos.length; i += 3) {
      const [x, y, z] = [pos[i]!, pos[i + 1]!, pos[i + 2]!];
      if (y <= 0.3 || y > 2.8) continue;
      expect(SHOPS[id].discs.some(([dx, dz, r]) => Math.hypot(x - dx, z - dz) <= r + 0.3), `${x.toFixed(2)},${y.toFixed(2)},${z.toFixed(2)}`).toBe(true);
    }
  });
});

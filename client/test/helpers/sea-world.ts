import { designWorld, type Dressing } from '../../src/world/dressing';
import { IslandLayout } from '../../src/world/island-layout';
import type { WorldLayout } from '../../src/world/layout';
import { CAMPUS } from '../../src/world/look';
import type { WorldData } from '../../src/domain/types';
import { portArt } from '../../src/sea/port-art';
import { harbours, portSites } from '../../src/sea/ports';
import { seaDressing } from '../../src/sea/sea-dressing';
import { SeaLayout } from '../../src/sea/sea-layout';

/** A course's sea as the game lays it: `designed` is the islands alone, `dressing` has the ports on them. */
export function seaWorld(world: WorldData): { layout: WorldLayout; designed: Dressing; dressing: Dressing } {
  const layout = new SeaLayout(new IslandLayout(CAMPUS.size)).layout(world);
  const sites = portSites(layout);
  const ports = harbours(layout, sites);
  const purposes = new Map(world.sections.flatMap((s) => s.activities).map((a) => [a.id, a.purpose]));
  const designed = designWorld(layout, world.courseId, CAMPUS.palette, (id) => purposes.get(id), sites);
  return { layout, designed, dressing: seaDressing(designed, ports.map((h, i) => portArt(h, CAMPUS.palette, i !== 0)), [...layout.hubs, ...layout.zones], ports) };
}

/** Whether no two islands share ground. In big courses some do: what stands on them cannot be judged. */
export function islandsApart(layout: WorldLayout): boolean {
  const all = [...layout.hubs, ...layout.zones];
  return all.every((a, i) => all.slice(i + 1).every((b) => Math.hypot(a.x - b.x, a.z - b.z) > a.radius + b.radius));
}

import type { WorldData } from '../domain/types';
import type { Circle, LayoutPolicy, WorldLayout, Zone } from '../world/layout';

/** Open water (m) added between a section island and its plaza: the crossing the boat sails. */
export const CROSSING = 230;
/**
 * The course as an archipelago on open sea: the plazas stay where `IslandLayout` puts them, every section island moves
 * `crossing` metres further out along its bearing from its plaza (plots with it): the boat is the only way across.
 */
export class SeaLayout implements LayoutPolicy {
  constructor(
    private readonly base: LayoutPolicy,
    private readonly crossing = CROSSING,
  ) {}

  layout(world: WorldData): WorldLayout {
    return pushOut(this.base.layout(world), this.crossing);
  }
}

/** The layout with every zone moved `by` metres away from its anchor. */
export function pushOut(l: WorldLayout, by: number): WorldLayout {
  const zones = l.zones.map((z): Zone => {
    const d = Math.hypot(z.x - z.anchor.x, z.z - z.anchor.z) || 1;
    const dx = ((z.x - z.anchor.x) / d) * by;
    const dz = ((z.z - z.anchor.z) / d) * by;
    return { ...z, x: z.x + dx, z: z.z + dz, plots: z.plots.map((p) => ({ ...p, x: p.x + dx, z: p.z + dz })) };
  });
  const extent = Math.max(l.extent, ...zones.map((z) => Math.hypot(z.x, z.z) + z.radius));
  return { ...l, zones, extent };
}

/** Whether two layouts put the same islands at the same places and sizes (only their plots may differ). */
export function sameSea(a: WorldLayout, b: WorldLayout): boolean {
  const same = (p: Circle, q: Circle): boolean => p.x === q.x && p.z === q.z && p.radius === q.radius;
  return (
    a.hubs.length === b.hubs.length &&
    a.zones.length === b.zones.length &&
    a.hubs.every((h, i) => same(h, b.hubs[i]!)) &&
    a.zones.every((z, i) => z.sectionId === b.zones[i]!.sectionId && z.angle === b.zones[i]!.angle && same(z, b.zones[i]!))
  );
}

import type { WorldData } from '../domain/types';
import type { LayoutPolicy, WorldLayout, Zone } from '../world/layout';
import { makeRoom } from './sea-room';

/** Open water (m) added between a section island and its plaza: the crossing the boat sails. */
export const CROSSING = 230;
/**
 * The course as an archipelago on open sea: the plazas stay where `IslandLayout` puts them, every section island moves
 * `crossing` metres further out along its bearing from its plaza (plots with it), and further where it would lie too near another: the boat is the only way across.
 */
export class SeaLayout implements LayoutPolicy {
  constructor(
    private readonly base: LayoutPolicy,
    private readonly crossing = CROSSING,
  ) {}

  layout(world: WorldData): WorldLayout {
    return makeRoom(pushOut(this.base.layout(world), this.crossing));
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

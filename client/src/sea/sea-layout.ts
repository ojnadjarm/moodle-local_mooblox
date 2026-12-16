import type { WorldData } from '../domain/types';
import type { Circle, LayoutPolicy, WorldLayout, Zone } from '../world/layout';

/** Open water (m) added between a section island and its plaza: the crossing the boat sails. */
export const CROSSING = 230;
/** Jetty length (m) past the island rim; the boat moors this far past its tip. */
export const JETTY = 7;
export const MOOR = 3.4;

/** Where an island's jetty starts (on its rim), the yaw it points out to sea, and the island at the lane's other end. */
export interface Dock {
  /** Island index (hubs, then zones). */
  readonly island: number;
  readonly x: number;
  readonly z: number;
  /** Yaw of the outward direction (bow of a moored boat). */
  readonly yaw: number;
  readonly to: number;
}

/**
 * The course as an archipelago on open sea: the plazas stay where `IslandLayout` puts them, every section island moves
 * `crossing` metres further out along its bearing from its plaza (plots with it). The bridge becomes a sea lane.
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

/** One dock at each end of every plaza-to-section and plaza-to-plaza lane, on the rim facing the other island. */
export function docks(l: WorldLayout): Dock[] {
  const islands: Circle[] = [...l.hubs, ...l.zones];
  const out: Dock[] = [];
  for (const k of l.links) out.push(dockOn(islands, k.from, k.to), dockOn(islands, k.to, k.from));
  l.zones.forEach((z, i) => {
    const hub = l.hubs.indexOf(z.anchor);
    if (hub < 0) return;
    const zi = l.hubs.length + i;
    out.push(dockOn(islands, hub, zi), dockOn(islands, zi, hub));
  });
  return out;
}

function dockOn(islands: readonly Circle[], from: number, to: number): Dock {
  const a = islands[from]!;
  const b = islands[to]!;
  const d = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  const ux = (b.x - a.x) / d;
  const uz = (b.z - a.z) / d;
  return { island: from, x: a.x + ux * a.radius, z: a.z + uz * a.radius, yaw: Math.atan2(ux, uz), to };
}

/** The jetty tip and the moored boat's spot of a dock. */
export function mooring(d: Dock): { tipX: number; tipZ: number; x: number; z: number } {
  const sx = Math.sin(d.yaw);
  const cz = Math.cos(d.yaw);
  const tip = JETTY - 1.4;
  return { tipX: d.x + sx * tip, tipZ: d.z + cz * tip, x: d.x + sx * (JETTY + MOOR), z: d.z + cz * (JETTY + MOOR) };
}

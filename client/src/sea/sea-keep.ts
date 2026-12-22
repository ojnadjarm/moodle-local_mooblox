import type { Circle, Plot, WorldLayout, Zone } from '../world/layout';

/** Open water (m) kept between a new island and every island already on the sea (ports, lighthouses and the boat's way round). */
const SEA_GAP = 60;
const BEARINGS = 120;
const STEP = 4;

/**
 * The running sea's next layout (T2807): every island already on it keeps its place and index, so nothing the kid sees moves.
 * A section still in the course keeps its island and size (its plots laid out afresh there); a section gone leaves its island empty in its
 * slot (a ghost the sea lets go of); a new section's island is appended, where `fresh` (the course laid out from scratch) puts it
 * when that water is free, else on the nearest free water round the hub. The plazas never change.
 */
export function keepSea(prev: WorldLayout, fresh: WorldLayout): WorldLayout {
  const byId = new Map(fresh.zones.map((z) => [z.sectionId, z]));
  const zones: Zone[] = prev.zones.map((z) => {
    const f = byId.get(z.sectionId);
    if (f && f.plots.length === z.plots.length && f.plots.every((p, i) => p.activityId === z.plots[i]!.activityId)) return z;
    // An island keeps its size too (its port, keeper and lighthouse stay put); a few more activities fit in its building band.
    return f ? { ...moveZone(f, z, z.angle, z.anchor), radius: z.radius } : { ...z, plots: [] };
  });
  const hub = prev.hubs[0]!;
  for (const f of fresh.zones) {
    if (prev.zones.some((z) => z.sectionId === f.sectionId)) continue;
    const all: Circle[] = [...prev.hubs, ...zones];
    const free = (x: number, z: number, r: number): boolean => all.every((c) => Math.hypot(x - c.x, z - c.z) >= r + c.radius + SEA_GAP);
    const anchor = prev.hubs.includes(f.anchor) ? f.anchor : (prev.hubs.find((h) => h.x === f.anchor.x && h.z === f.anchor.z) ?? null);
    if (anchor && free(f.x, f.z, f.radius)) {
      zones.push({ ...f, anchor });
      continue;
    }
    const spot = freeSpot(hub, f.radius, Math.hypot(f.x - hub.x, f.z - hub.z), free);
    zones.push(moveZone(f, { x: spot.x, z: spot.z }, spot.angle, hub));
  }
  const extent = Math.max(prev.extent, ...zones.map((z) => Math.hypot(z.x, z.z) + z.radius));
  return { ...prev, zones, extent };
}

/** Section ids of the zones in `l` that hold no section of `sections` (the ghosts). */
export function ghostZones(l: WorldLayout, sections: readonly { readonly id: number }[]): Set<number> {
  const ids = new Set(sections.map((s) => s.id));
  return new Set(l.zones.filter((z) => !ids.has(z.sectionId)).map((z) => z.sectionId));
}

/** Whether zone `a` and `b` are the same island with the same plots (nothing to build again). */
export function sameZone(a: Zone, b: Zone): boolean {
  return a.sectionId === b.sectionId && a.x === b.x && a.z === b.z && a.radius === b.radius && a.angle === b.angle && samePlots(a.plots, b.plots);
}

function samePlots(a: readonly Plot[], b: readonly Plot[]): boolean {
  return a.length === b.length && a.every((p, i) => p.activityId === b[i]!.activityId && p.x === b[i]!.x && p.z === b[i]!.z && p.facing === b[i]!.facing);
}

/** `z` turned and carried (plots with it) to centre `at`, bearing `angle` from `anchor`. */
function moveZone(z: Zone, at: { x: number; z: number }, angle: number, anchor: Circle): Zone {
  const turn = angle - z.angle;
  if (turn === 0 && at.x === z.x && at.z === z.z) return { ...z, anchor };
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  const plots = z.plots.map((p): Plot => {
    const dx = p.x - z.x;
    const dz = p.z - z.z;
    return { ...p, x: at.x + dx * cos - dz * sin, z: at.z + dx * sin + dz * cos, facing: p.facing - turn };
  });
  return { ...z, x: at.x, z: at.z, angle, anchor, plots };
}

/** The free spot nearest `want` m out from the hub, any bearing; further out until one is free. */
function freeSpot(hub: Circle, radius: number, want: number, free: (x: number, z: number, r: number) => boolean): { x: number; z: number; angle: number } {
  for (let d = want; ; d += STEP) {
    for (let k = 0; k < BEARINGS; k++) {
      const angle = (k / BEARINGS) * 2 * Math.PI;
      const x = hub.x + Math.cos(angle) * d;
      const z = hub.z + Math.sin(angle) * d;
      if (free(x, z, radius)) return { x, z, angle };
    }
  }
}

/** Where a piece of dressing stands: its spot, a segment's start, its bridge, or its island's centre. */
function spotOf(item: unknown): { x: number; z: number } | null {
  const o = item as { x?: number; z?: number; ax?: number; az?: number; island?: { x: number; z: number }; bridge?: { ax: number; az: number } };
  if (typeof o.x === 'number' && typeof o.z === 'number') return { x: o.x, z: o.z };
  if (typeof o.ax === 'number' && typeof o.az === 'number') return { x: o.ax, z: o.az };
  if (o.bridge) return { x: o.bridge.ax, z: o.bridge.az };
  return o.island ?? null;
}

/**
 * The running dressing with the islands built again taken from `fresh`: every list keeps the old pieces standing outside them
 * and takes `fresh`'s inside them (`rebuilt` says which spots those are); one-off fields stay the old ones.
 */
export function mergeDressing<T extends object>(old: T, fresh: T, rebuilt: (x: number, z: number) => boolean): T {
  const out = { ...old } as Record<string, unknown>;
  for (const [key, value] of Object.entries(fresh)) {
    const was = (old as Record<string, unknown>)[key];
    if (!Array.isArray(value) || !Array.isArray(was)) continue;
    const inside = (item: unknown): boolean => {
      const s = spotOf(item);
      return !!s && rebuilt(s.x, s.z);
    };
    out[key] = [...was.filter((i) => !inside(i)), ...value.filter(inside)];
  }
  return out as T;
}

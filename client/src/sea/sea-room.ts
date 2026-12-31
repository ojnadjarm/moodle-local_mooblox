import type { Circle, WorldLayout, Zone } from '../world/layout';
import { portSites } from './ports';

/** Least open water (m) between two islands' rims, and between a harbour and anything else: the boat's way through. */
export const RIM_ROOM = 40;
export const WAY = 20;
/** The water a port needs, as discs `u` m out from the rim on its axis: the harbour itself, then the way in. */
type Reach = readonly { readonly u: number; readonly r: number }[];
/** A harbour of 45 m, its walls 25 m to each side (T3271), and today's 26 m, which the extra plazas keep. */
const HARBOUR: Reach = [{ u: 21, r: 27 }, { u: 62, r: 10 }];
const PLAZA_PORT: Reach = [{ u: 13, r: 18 }, { u: 42, r: 10 }];
/** How far (m) an island without room moves out at a time. */
const STEP = 4;

/** An island with the water its port needs. */
export interface Berthed {
  readonly rim: Circle;
  readonly harbour: Circle;
  readonly entry: Circle;
}

/** Island `c` with its port on `bearing`. */
export function berthed(c: Circle, bearing: number, reach: Reach = HARBOUR): Berthed {
  const at = (d: Reach[number]): Circle => ({ x: c.x + Math.cos(bearing) * (c.radius + d.u), z: c.z + Math.sin(bearing) * (c.radius + d.u), radius: d.r });
  return { rim: c, harbour: at(reach[0]!), entry: at(reach[1]!) };
}

/** Every plaza of a sea with its port; only the main island's may grow. */
export function berthedHubs(l: WorldLayout): Berthed[] {
  return portSites(l).slice(0, l.hubs.length).map((p) => berthed(l.hubs[p.island]!, p.bearing, p.island === 0 ? HARBOUR : PLAZA_PORT));
}

/** A section island with its port, which faces back along its bearing. */
export const berthedZone = (z: Pick<Zone, 'x' | 'z' | 'radius' | 'angle'>): Berthed => berthed(z, z.angle + Math.PI);

/** Whether two islands lie clear of each other: both whole, room for both harbours and a way in to each. */
export function apart(a: Berthed, b: Berthed): boolean {
  return (
    water(a.rim, b.rim) >= RIM_ROOM && water(a.harbour, b.harbour) >= WAY &&
    [a.harbour, a.entry].every((c) => water(c, b.rim) >= WAY) && [b.harbour, b.entry].every((c) => water(c, a.rim) >= WAY) &&
    water(a.entry, b.harbour) >= 0 && water(b.entry, a.harbour) >= 0
  );
}

const water = (a: Circle, b: Circle): number => Math.hypot(a.x - b.x, a.z - b.z) - a.radius - b.radius;

/**
 * The sea with room round every section island: in course order, one that has it stays exactly where it is, one that does not
 * moves straight away from the main island, no further than it must. It keeps its turn, so it is the same island further out.
 */
export function makeRoom(l: WorldLayout): WorldLayout {
  const placed = berthedHubs(l);
  const zones = l.zones.map((z): Zone => {
    const far = Math.hypot(z.x - l.hub.x, z.z - l.hub.z);
    const [ux, uz] = [(z.x - l.hub.x) / far, (z.z - l.hub.z) / far];
    for (let d = 0; ; d += STEP) {
      const moved = d === 0 ? z : { ...z, x: z.x + ux * d, z: z.z + uz * d };
      const b = berthedZone(moved);
      if (!placed.every((p) => apart(b, p))) continue;
      placed.push(b);
      return d === 0 ? z : { ...moved, plots: z.plots.map((p) => ({ ...p, x: p.x + ux * d, z: p.z + uz * d })) };
    }
  });
  return { ...l, zones, extent: Math.max(l.extent, ...zones.map((z) => Math.hypot(z.x, z.z) + z.radius)) };
}

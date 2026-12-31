import type { Circle, WorldLayout, Zone } from '../world/layout';
import { plazaBearing, portSites } from './ports';

/** Least open water (m) between two islands' rims, and between a harbour and anything else: the boat's way through. */
export const RIM_ROOM = 40;
export const WAY = 20;
/** The water a port needs, as discs `u` m out from the rim on its axis: the harbour itself, then the way in. */
type Reach = readonly { readonly u: number; readonly r: number }[];
/** A harbour of 45 m, its walls 25 m to each side (T3271). */
const HARBOUR: Reach = [{ u: 21, r: 27 }, { u: 62, r: 10 }];
/** How far (m) an island without room moves out at a time. */
const STEP = 4;

/** An island with the water its port needs. */
export interface Berthed {
  readonly rim: Circle;
  readonly harbour: Circle;
  readonly entry: Circle;
}

/** Island `c` with its port on `bearing`. */
export function berthed(c: Circle, bearing: number): Berthed {
  const at = (d: Reach[number]): Circle => ({ x: c.x + Math.cos(bearing) * (c.radius + d.u), z: c.z + Math.sin(bearing) * (c.radius + d.u), radius: d.r });
  return { rim: c, harbour: at(HARBOUR[0]!), entry: at(HARBOUR[1]!) };
}

/** Every plaza of a sea with its port. */
export function berthedHubs(l: WorldLayout): Berthed[] {
  return portSites(l).slice(0, l.hubs.length).map((p) => berthed(l.hubs[p.island]!, p.bearing));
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
 * The sea with room round every island, in course order: one that has it stays exactly where it is. A section island that does not
 * moves straight away from the main island, no further than it must: it keeps its turn, so it is the same island further out. A
 * further plaza comes just before its first section, on the nearest water with room, and carries its sections along.
 */
export function makeRoom(l: WorldLayout): WorldLayout {
  const placed = [berthedHubs(l)[0]!];
  /** Moves an island the first of the ways `by` that gives it room, its port then as `at` lays it, and takes that water. */
  const settle = (ways: Iterable<By>, at: (by: By) => Berthed): By => {
    for (const by of ways) {
      const b = at(by);
      if (!placed.every((p) => apart(b, p))) continue;
      placed.push(b);
      return by;
    }
    throw new Error('mooblox: no room at sea');
  };
  const hubs = [l.hub];
  const zones = l.zones.map((z): Zone => {
    const h = l.hubs.indexOf(z.anchor);
    while (hubs.length <= h) {
      const hub = l.hubs[hubs.length]!;
      const port = (c: Circle): Berthed => berthed(c, plazaBearing(l, hub, c));
      hubs.push(shifted(hub, settle(ways(outward(hub, l.hub), TURNS), (by) => port(shifted(hub, by)))));
    }
    const anchor = hubs[h]!;
    const carried = anchor === z.anchor ? z : { ...moved(z, { x: anchor.x - z.anchor.x, z: anchor.z - z.anchor.z }), anchor };
    return moved(carried, settle(ways(outward(carried, l.hub), 1), (by) => berthedZone(shifted(carried, by))));
  });
  return { ...l, hubs, zones, extent: Math.max(l.extent, ...[...hubs, ...zones].map((z) => Math.hypot(z.x, z.z) + z.radius)) };
}

/** Directions a plaza may move in. */
const TURNS = 24;
/** The furthest (m) an island moves. */
const FAR = 4000;

/** Ways to move, the shortest first, in `turns` directions from bearing `out` on. */
function* ways(out: number, turns: number): Generator<By> {
  yield { x: 0, z: 0 };
  for (let d = STEP; d < FAR; d += STEP) for (let k = 0; k < turns; k++) yield { x: Math.cos(out + (k / turns) * 2 * Math.PI) * d, z: Math.sin(out + (k / turns) * 2 * Math.PI) * d };
}

const outward = (c: Circle, from: Circle): number => Math.atan2(c.z - from.z, c.x - from.x);
type By = { readonly x: number; readonly z: number };
const shifted = <C extends Circle>(c: C, by: By): C => (by.x || by.z ? { ...c, x: c.x + by.x, z: c.z + by.z } : c);
/** A section island moved with its activities. */
const moved = (z: Zone, by: By): Zone => (by.x || by.z ? { ...shifted(z, by), plots: z.plots.map((p) => shifted(p, by)) } : z);

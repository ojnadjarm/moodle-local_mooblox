import { WATER_Y } from '../../world/dressing';
import { headland } from '../../world/land-plan';
import { tideMask, TIDE_ROOM } from '../../world/tide-level';
import type { Circle } from '../../world/layout';

/** Bearings from the port the road may take, the best first: over the bay between the right headland and the hill. */
const WAYS = [2.45, 2.3, 2.6, 2.15, 2.75] as const;
/** The smallest island with a back of its own (m). */
const LEAST = 19;
/** How far (m) the sea falls, and how deep a child may wade: at low tide, and at last when it is back. */
export const EBB = 1.8;
export const WADE = [0.1, 0.35] as const;
/** The bed: its height at the coast (just under the sea), how it falls (m a metre), and from where it falls faster. */
const BED = { top: WATER_Y - 0.06, fall: 0.03, edge: 38, steep: 0.08 } as const;
/** Along the road, metres out from the grass: where a walk leaves the lawn, the steps' foot, where it stops before the machine, and the machine. */
export const ROAD = { lawn: -1.6, foot: 7.2, first: 0.5, steps: 5.8, machine: 31 } as const;
/** Half the width (m) round the steps where a child may still wade once the sea is back. */
const FORD = 4;

/** Where the tide goes out: an island, the bearing of the road and its direction. */
export interface TidePlace {
  readonly c: Circle;
  /** The bearing of the road from the port (rad), and the port's own in the world. */
  readonly way: number;
  readonly entry: number;
  readonly dx: number;
  readonly dz: number;
}

export function tidePlace(c: Circle, entry: number, way: number): TidePlace {
  const a = entry - way;
  return { c, way, entry, dx: Math.cos(a), dz: Math.sin(a) };
}

/** A place as the tide counts it: rad off the road (positive to the left going out), metres from the island's middle and metres past its grass. */
export function seen(p: TidePlace, x: number, z: number): { a: number; r: number; d: number } {
  const [ox, oz] = [x - p.c.x, z - p.c.z];
  const a = Math.atan2(p.dx * oz - p.dz * ox, p.dx * ox + p.dz * oz);
  const r = Math.hypot(ox, oz);
  return { a, r, d: r - reach(p, a) };
}

/** How far (m) the grass runs from the island's middle, `a` rad off the road. */
export function reach(p: TidePlace, a: number): number {
  const b = p.way - a;
  return p.c.radius + headland(b - 2 * Math.PI * Math.round(b / (2 * Math.PI)), p.c.radius);
}

/** The world spot `a` rad off the road and `d` m past the grass. */
export function spotAt(p: TidePlace, a: number, d: number): { x: number; z: number } {
  const r = reach(p, a) + d;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  return { x: p.c.x + (p.dx * c - p.dz * s) * r, z: p.c.z + (p.dz * c + p.dx * s) * r };
}

/** The sea's bed `a` rad off the road and `d` m past the grass: even along the road, in low ribs and hollows beside it. */
export function bedAt(a: number, r: number, d: number): number {
  const out = Math.max(0, d);
  const wave = 0.07 * Math.sin(r * 0.42 + a * 7) + 0.09 * Math.sin(a * 15 + r * 0.17);
  return BED.top - BED.fall * out - BED.steep * Math.max(0, out - BED.edge) + wave * Math.min(1, out / 9) * Math.min(1, Math.max(0, Math.abs(a * r) - 5) / 6);
}

/** How deep (m) the water stands at (x, z) with the sea `drop` m down; below zero it is dry. */
export function depthAt(p: TidePlace, x: number, z: number, drop: number): number {
  const { a, r, d } = seen(p, x, z);
  return WATER_Y - drop * tideMask(a, r - p.c.radius) - bedAt(a, r, d);
}

/** How deep a child may stand there, the less the further the sea is back; round the steps it stays a ford. */
export function wadeAt(a: number, r: number, drop: number): number {
  const [least, most] = WADE;
  return Math.abs(Math.sin(a) * r) < FORD && Math.abs(a) < 1 ? most : least + (most - least) * Math.min(1, drop / EBB);
}

/** What lies at sea that the tide keeps clear of. */
export interface TideRoom {
  /** Other islands, rocks, sights: nothing of them may stand in the lowered sea. */
  readonly solids: readonly Circle[];
  /** Whether something grows or stands within `r` m of a spot on the lawn. */
  taken(x: number, z: number, r: number): boolean;
}

/** The road out from island `c`, whose port lies at `entry` rad, or null where the sea cannot draw back. */
export function planTide(c: Circle, entry: number, room: TideRoom): TidePlace | null {
  if (c.radius < LEAST) return null;
  for (const way of WAYS) {
    const p = tidePlace(c, entry, way);
    const top = spotAt(p, 0, ROAD.lawn);
    if (room.taken(top.x, top.z, 1.1)) continue;
    const meets = room.solids.some((s) => {
      const far = Math.hypot(s.x - c.x, s.z - c.z);
      if (far - s.radius > c.radius + TIDE_ROOM.far[1]) return false;
      const { a } = seen(p, s.x, s.z);
      const near = Math.max(0, Math.abs(a) - Math.asin(Math.min(1, (s.radius + 3) / Math.max(far, 1))));
      return tideMask(near, Math.max(0, far - s.radius - 3 - c.radius)) > 0.12;
    });
    if (!meets) return p;
  }
  return null;
}


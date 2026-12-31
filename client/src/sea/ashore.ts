import { inFrom, type Island } from '../world/coast';
import { landReach } from '../world/land-plan';
import { onDeck, type Deck } from '../world/dressing';
import type { WalkGrid } from '../world/walk-grid';
import { walkPath, type GroundPoint } from '../world/walk-tour';
import { toPort } from './harbour';
import { armAt, landingOf, onLanding, onQuay, PORT, portPoint, type Harbour } from './ports';
import { quayHalf } from '../world/quay-edge';
import { LANDING_IN } from './sea-dressing';

/** A guided walk's waypoint. */
export interface Leg {
  readonly x: number;
  readonly z: number;
  readonly r: number;
}

/** Where a walk turns onto the stair's axis at its head: inside the newels (port space). */
const STAIR_HEAD = PORT.quay - 1.2;
/** Half the width of the ground beside the landing and the piers that still leads onto them. */
const BESIDE = PORT.stageHalf + 0.5;

/** The walk from a port's landing stage up its stair, over the quay, to the island's landing (the walk grid's seed). */
export function ashoreLead(h: Harbour): Leg[] {
  return [
    { ...portPoint(h, STAIR_HEAD, 0), r: 0.6 },
    { ...portPoint(h, -LANDING_IN, 0), r: 1.2 },
  ];
}

/** Where the slip starts left of the boat: past it there is no walk (port space). */
const SLIP = -2.5;

/** Whether (u, v) in port `h`'s frame is over its stair, stage or pier. */
const onStage = (u: number, v: number): boolean => u > PORT.quay && u <= PORT.tip + 1.5 && Math.abs(v) <= BESIDE && (u <= PORT.stageEnd || v > SLIP);

/** The turns a walk takes from port `h`'s quay out to a spot on its stair, stage, piers, arm or landing; none on the quay, null off the port. */
function turnsTo(h: Harbour, p: GroundPoint): Leg[] | null {
  const { u, v } = toPort(h, p.x, p.z);
  const at = (q: { u: number; v: number }, r: number): Leg => ({ ...portPoint(h, q.u, q.v), r });
  if (onQuay(h, u, v)) return [];
  const down = [at({ u: STAIR_HEAD, v: 0 }, 0.6), at({ u: PORT.stage + 0.5, v: 0 }, 0.6)];
  if (onStage(u, v)) return u <= PORT.stageEnd ? down : [...down, at({ u: PORT.stageEnd - 0.6, v: PORT.finger }, 0.4)];
  const l = landingOf(h);
  const on = onLanding(h, u, v);
  if (!l || !on) return null;
  const arm = [0.05, 0.5, 1].map((t) => at(armAt(l, t), 0.6));
  return [...down, ...(on === 'landing' ? arm : arm.slice(0, Math.hypot(u - l.arm[0].u, v - l.arm[0].v) < 2.5 ? 1 : 2))];
}

/** The way between two spots on port `h`, by the turns they do not share. */
function across(a: readonly Leg[], b: readonly Leg[]): Leg[] {
  let same = 0;
  while (same < a.length && a[same]!.x === b[same]?.x && a[same]!.z === b[same]?.z) same++;
  return [...a.slice(same).reverse(), ...b.slice(same)];
}

/** From a spot on port `h` (off the island's walk grid) back over its quay to the island's landing; none elsewhere. */
export function quayLead(h: Harbour, from: GroundPoint): Leg[] {
  const l = toPort(h, from.x, from.z);
  const turns = turnsTo(h, from);
  if (!turns || (!turns.length && Math.abs(l.v) < 1.5)) return [];
  const wing = { ...portPoint(h, Math.min(l.u, STAIR_HEAD), 0), r: 0.6 };
  return [...(turns.length ? turns.reverse() : [wing]), { ...portPoint(h, -LANDING_IN, 0), r: 1.2 }];
}

/** The walk from `from` on an island (or on its port's walks) down to the port's landing stage, ending on the boarding step; null when none gets there. */
export function departureRoute(grid: WalkGrid, h: Harbour, from: GroundPoint): Leg[] | null {
  const step = { ...h.step, r: 0.4 };
  const quay = { ...portPoint(h, STAIR_HEAD, 0), r: 0.6 };
  const l = toPort(h, from.x, from.z);
  const turns = turnsTo(h, from);
  if (turns?.length) return [...across(turns, turnsTo(h, h.step)!), step];
  if (l.u > STAIR_HEAD && Math.abs(l.v) < 1.5) return [step];
  if (l.u > -LANDING_IN && Math.abs(l.v) < 1.5) return [quay, step];
  if (turns) return [{ ...portPoint(h, Math.min(l.u, STAIR_HEAD), 0), r: 0.6 }, quay, step];
  try {
    return [...walkPath(grid, from, [portPoint(h, -LANDING_IN, 0)]), quay, step];
  } catch {
    return null;
  }
}

/** Metres round a clicked spot a walkable one is looked for (a click on a house walks up to it). */
const SNAP = 9;

/** The walkable spot nearest (x, z) that a walk reaches, itself when it is one; null when none is near. */
export function nearestWalkable(grid: WalkGrid, x: number, z: number): GroundPoint | null {
  if (grid.reachable(x, z)) return { x, z };
  for (let r = grid.cellSize; r <= SNAP; r += grid.cellSize) {
    const n = Math.ceil((Math.PI * 2 * r) / grid.cellSize);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      const p = { x: x + Math.sin(a) * r, z: z + Math.cos(a) * r };
      if (grid.reachable(p.x, p.z)) return p;
    }
  }
  return null;
}

/** Where a kid stands for a click at `p` on port `h`: before the rainbow's foot when it is on it, else there. */
function standAt(h: Harbour, p: GroundPoint): GroundPoint {
  const l = landingOf(h);
  if (!l) return p;
  const { u, v } = toPort(h, p.x, p.z);
  const [du, dv] = [u - l.u, v - l.v];
  const [far, aside] = [du * l.out.u + dv * l.out.v, du * l.out.v - dv * l.out.u];
  return far > 0.5 && far < l.r + 1 && Math.abs(aside) < 1.7 ? portPoint(h, l.u, l.v) : p;
}

/** The walk from `from` to a clicked spot, both on an island or on port `h`'s quay, stage, piers and landing, by the port's stair where it takes one; null when none gets there. */
export function spotRoute(grid: WalkGrid, h: Harbour, from: GroundPoint, clicked: GroundPoint): Leg[] | null {
  const to = standAt(h, clicked);
  const quay = { ...portPoint(h, STAIR_HEAD, 0), r: 0.6 };
  const landing = { ...portPoint(h, -LANDING_IN, 0), r: 1.2 };
  const wing = (p: GroundPoint, turns: Leg[]): Leg[] => (turns.length || Math.abs(toPort(h, p.x, p.z).v) < 1.5 ? turns : [quay]);
  const [a, b] = [turnsTo(h, from), turnsTo(h, to)];
  const end = { x: to.x, z: to.z, r: 0.5 };
  if (a && b) return [...across(a, b), end];
  const up = a ? [...wing(from, a).reverse(), landing] : [];
  const goal = b ? landing : nearestWalkable(grid, to.x, to.z);
  if (!goal) return null;
  try {
    const legs = walkPath(grid, up.at(-1) ?? from, [goal]);
    if (!b) legs[legs.length - 1] = { ...goal, r: 0.5 };
    return [...up, ...legs, ...(b ? [...wing(to, b), end] : [])];
  } catch {
    return null;
  }
}

/** Metres past an island's rim its beach still counts as land. */
const RIM = 2;
/** The same where an island has a coast of its own: its beach runs further out. */
const BEACH = 6;

/** Metres past a deck's rounded ends its corners reach. */
const DECK_EDGE = 1.3;

/** Whether (x, z) is over an island (its beach included) or a port's walks (quay, stair, stage, piers, the rainbow's landing). */
export function onLand(circles: readonly Island[], ports: readonly Harbour[], x: number, z: number, decks?: readonly Deck[]): boolean {
  if (onDeck(decks, x, z, DECK_EDGE)) return true;
  if (circles.some((c) => (c.coast ? inFrom(c, x, z) > -BEACH : Math.hypot(x - c.x, z - c.z) < landReach(c, x, z) + RIM))) return true;
  return ports.some((h) => {
    const l = toPort(h, x, z);
    return (l.u > -RIM && l.u <= PORT.quay && Math.abs(l.v) < quayHalf(h.big) + 0.5) || onStage(l.u, l.v) || onLanding(h, l.u, l.v) !== null;
  });
}

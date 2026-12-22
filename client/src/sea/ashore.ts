import type { Circle, Plot } from '../world/layout';
import { landReach } from '../world/land-plan';
import { plotRoute } from '../world/plot-route';
import type { WalkGrid } from '../world/walk-grid';
import { walkPath, type GroundPoint } from '../world/walk-tour';
import { toPort } from './harbour';
import { onQuay, PORT, portPoint, quayHalf, type Harbour } from './ports';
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

/** From a spot on a wing of port `h`'s quay (off the island's walk grid): across to the slip axis, then to the island's landing; none elsewhere. */
export function quayLead(h: Harbour, from: GroundPoint): Leg[] {
  const l = toPort(h, from.x, from.z);
  if (!onQuay(h, l.u, l.v) || Math.abs(l.v) < 1.5) return [];
  return [{ ...portPoint(h, Math.min(l.u, STAIR_HEAD), 0), r: 0.6 }, { ...portPoint(h, -LANDING_IN, 0), r: 1.2 }];
}

/** The walk from a port's landing stage to `plot` on its island; null when none gets there. */
export function arrivalRoute(grid: WalkGrid, h: Harbour, plot: Plot): Leg[] | null {
  return plotRoute(grid, h.step, plot, ashoreLead(h));
}

/** The walk from `from` on an island (or on its port's walks) down to the port's landing stage, ending on the boarding step; null when none gets there. */
export function departureRoute(grid: WalkGrid, h: Harbour, from: GroundPoint): Leg[] | null {
  const step = { ...h.step, r: 0.4 };
  const quay = { ...portPoint(h, STAIR_HEAD, 0), r: 0.6 };
  const l = toPort(h, from.x, from.z);
  if (l.u > PORT.stageEnd && Math.abs(l.v) < BESIDE) return [{ ...portPoint(h, PORT.stageEnd - 0.8, l.v), r: 0.6 }, step];
  if (l.u > STAIR_HEAD && (l.u > PORT.quay || Math.abs(l.v) < 1.5)) return [step];
  if (l.u > -LANDING_IN && Math.abs(l.v) < 1.5) return [quay, step];
  if (onQuay(h, l.u, l.v)) return [{ ...portPoint(h, Math.min(l.u, STAIR_HEAD), 0), r: 0.6 }, quay, step];
  try {
    return [...walkPath(grid, from, [portPoint(h, -LANDING_IN, 0)]).map((p) => ({ x: p.x, z: p.z, r: 1.2 })), quay, step];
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

/** The walk from `from` to a clicked spot, both on an island or on port `h`'s quay, stage and finger piers, by the port's stair where it takes one; null when none gets there. */
export function spotRoute(grid: WalkGrid, h: Harbour, from: GroundPoint, to: GroundPoint): Leg[] | null {
  const quay = { ...portPoint(h, STAIR_HEAD, 0), r: 0.6 };
  const foot = { ...portPoint(h, PORT.stage + 0.5, 0), r: 0.6 };
  const roots = [-1, 1].map((side) => ({ ...portPoint(h, PORT.stageEnd - 0.6, side * PORT.finger), r: 0.4 }));
  const landing = { ...portPoint(h, -LANDING_IN, 0), r: 1.2 };
  // The turns from the quay out to a spot on the port; null on the island itself.
  const out = (p: GroundPoint): Leg[] | null => {
    const l = toPort(h, p.x, p.z);
    if (onQuay(h, l.u, l.v)) return [];
    if (l.u <= PORT.quay || l.u > PORT.tip + 1.5 || Math.abs(l.v) > BESIDE) return null;
    return l.u <= PORT.stageEnd ? [quay, foot] : [quay, foot, roots[l.v < 0 ? 0 : 1]!];
  };
  const wing = (p: GroundPoint, turns: Leg[]): Leg[] => (turns.length || Math.abs(toPort(h, p.x, p.z).v) < 1.5 ? turns : [quay]);
  const [a, b] = [out(from), out(to)];
  const end = { x: to.x, z: to.z, r: 0.5 };
  if (a && b) {
    let same = 0;
    while (same < a.length && a[same] === b[same]) same++;
    return [...a.slice(same).reverse(), ...b.slice(same), end];
  }
  const up = a ? [...wing(from, a).reverse(), landing] : [];
  const goal = b ? landing : nearestWalkable(grid, to.x, to.z);
  if (!goal) return null;
  try {
    const legs = walkPath(grid, up.at(-1) ?? from, [goal]).map((p) => ({ x: p.x, z: p.z, r: 1.2 }));
    if (!b) legs[legs.length - 1]!.r = 0.5;
    return [...up, ...legs, ...(b ? [...wing(to, b), end] : [])];
  } catch {
    return null;
  }
}

/** Metres past an island's rim its beach still counts as land. */
const RIM = 2;

/** Whether (x, z) is over an island (its beach included) or a port's walks (quay, stair, landing stage, finger piers). */
export function onLand(circles: readonly Circle[], ports: readonly Harbour[], x: number, z: number): boolean {
  if (circles.some((c) => Math.hypot(x - c.x, z - c.z) < landReach(c, x, z) + RIM)) return true;
  return ports.some((h) => {
    const l = toPort(h, x, z);
    return l.u > -RIM && l.u < PORT.tip + 1.5 && Math.abs(l.v) < (l.u > PORT.quay ? BESIDE : quayHalf(h.big) + 0.5);
  });
}

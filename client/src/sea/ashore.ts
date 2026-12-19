import type { Circle, Plot } from '../world/layout';
import { plotRoute } from '../world/plot-route';
import type { WalkGrid } from '../world/walk-grid';
import { walkPath, type GroundPoint } from '../world/walk-tour';
import { toPort } from './harbour';
import { PORT, portPoint, quayHalf, type Harbour } from './ports';
import { LANDING_IN } from './sea-dressing';

/** A guided walk's waypoint. */
export interface Leg {
  readonly x: number;
  readonly z: number;
  readonly r: number;
}

/** The walk from a port's landing stage up its stair, over the quay, to the island's landing (the walk grid's seed). */
export function ashoreLead(h: Harbour): Leg[] {
  return [
    { ...portPoint(h, PORT.quay - 0.8, 0), r: 0.6 },
    { ...portPoint(h, -LANDING_IN, 0), r: 1.2 },
  ];
}

/** From a spot on a wing of port `h`'s quay (off the island's walk grid): across to the slip axis, then to the island's landing; none elsewhere. */
export function quayLead(h: Harbour, from: GroundPoint): Leg[] {
  const l = toPort(h, from.x, from.z);
  if (l.u < -1.2 || l.u > PORT.quay || Math.abs(l.v) < 1.5 || Math.abs(l.v) > quayHalf(h.big) + 0.3) return [];
  return [{ ...portPoint(h, Math.min(l.u, PORT.quay - 0.8), 0), r: 0.6 }, { ...portPoint(h, -LANDING_IN, 0), r: 1.2 }];
}

/** The walk from a port's landing stage to `plot` on its island; null when none gets there. */
export function arrivalRoute(grid: WalkGrid, h: Harbour, plot: Plot): Leg[] | null {
  return plotRoute(grid, h.step, plot, ashoreLead(h));
}

/** The walk from `from` on an island (or on its port's walks) down to the port's landing stage, ending on the boarding step; null when none gets there. */
export function departureRoute(grid: WalkGrid, h: Harbour, from: GroundPoint): Leg[] | null {
  const step = { ...h.step, r: 0.4 };
  const quay = { ...portPoint(h, PORT.quay - 0.8, 0), r: 0.6 };
  const l = toPort(h, from.x, from.z);
  if (l.u > PORT.stageEnd && Math.abs(l.v) < 5) return [{ ...portPoint(h, PORT.stage + 0.5, l.v), r: 0.6 }, step];
  if (l.u > PORT.quay - 0.8 && Math.abs(l.v) < 5) return [step];
  if (l.u > -LANDING_IN && Math.abs(l.v) < 3) return [quay, step];
  if (l.u > -1.2 && Math.abs(l.v) < quayHalf(h.big) + 0.3) return [quay, step];
  try {
    return [...walkPath(grid, from, [portPoint(h, -LANDING_IN, 0)]).map((p) => ({ x: p.x, z: p.z, r: 1.2 })), quay, step];
  } catch {
    return null;
  }
}

/** Metres past an island's rim its beach still counts as land. */
const RIM = 2;

/** Whether (x, z) is over an island (its beach included) or a port's walks (quay, stair, landing stage, finger piers). */
export function onLand(circles: readonly Circle[], ports: readonly Harbour[], x: number, z: number): boolean {
  if (circles.some((c) => Math.hypot(x - c.x, z - c.z) < c.radius + RIM)) return true;
  return ports.some((h) => {
    const l = toPort(h, x, z);
    return l.u > -RIM && l.u < PORT.tip + 0.5 && Math.abs(l.v) < quayHalf(h.big) + 0.5;
  });
}

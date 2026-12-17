import type { Circle, Plot } from '../world/layout';
import { plotRoute } from '../world/plot-route';
import type { WalkGrid } from '../world/walk-grid';
import { toPort } from './harbour';
import { PORT, portPoint, type Harbour } from './ports';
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

/** The walk from a port's landing stage to `plot` on its island; null when none gets there. */
export function arrivalRoute(grid: WalkGrid, h: Harbour, plot: Plot): Leg[] | null {
  return plotRoute(grid, h.step, plot, ashoreLead(h));
}

/** Metres past an island's rim its beach still counts as land. */
const RIM = 2;

/** Whether (x, z) is over an island (its beach included) or a port's walks (quay, stair, landing stage, finger piers). */
export function onLand(circles: readonly Circle[], ports: readonly Harbour[], x: number, z: number): boolean {
  if (circles.some((c) => Math.hypot(x - c.x, z - c.z) < c.radius + RIM)) return true;
  return ports.some((h) => {
    const l = toPort(h, x, z);
    return l.u > -RIM && l.u < PORT.tip + 0.5 && Math.abs(l.v) < (h.big ? 8 : 5);
  });
}

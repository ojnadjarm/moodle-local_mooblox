import type { Circle } from '../world/layout';

/** A learning current: the way from a finished island's dock to the next open island's dock (chart data; nothing pushes the boat). */
export interface Current {
  readonly from: number;
  readonly to: number;
  readonly points: readonly { x: number; z: number }[];
}

/** Ribbon half-width (m), the push at its centre (m/s) and how far a polyline keeps from islands on the way. */
export const FLOW = { half: 6, push: 6, clear: 26 } as const;

/** Island pairs (index into `circles`) that get a current: from a finished step to the next open one. */
export function currentEdges(steps: readonly { island: number; finished: boolean; open: boolean }[]): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i + 1 < steps.length; i++) if (steps[i]!.finished && steps[i + 1]!.open) out.push([steps[i]!.island, steps[i + 1]!.island]);
  return out;
}

/** A polyline from a to b that bends round every other island in the way (one detour per island). */
export function routeAround(a: { x: number; z: number }, b: { x: number; z: number }, islands: readonly Circle[], skip: readonly number[], clear: number = FLOW.clear): { x: number; z: number }[] {
  const pts = [a];
  for (let i = 0; i < islands.length; i++) {
    if (skip.includes(i)) continue;
    const c = islands[i]!;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len2 = dx * dx + dz * dz;
    const t = Math.max(0, Math.min(1, ((c.x - a.x) * dx + (c.z - a.z) * dz) / len2));
    const px = a.x + dx * t - c.x;
    const pz = a.z + dz * t - c.z;
    const d = Math.hypot(px, pz);
    const need = c.radius + clear;
    if (d >= need) continue;
    // Out past the island on the side the line already leans to.
    const nx = d > 0.01 ? px / d : -dz / Math.sqrt(len2);
    const nz = d > 0.01 ? pz / d : dx / Math.sqrt(len2);
    pts.push({ x: c.x + nx * need, z: c.z + nz * need });
  }
  pts.push(b);
  return pts;
}

/** The current's push at (x, z): along the nearest segment, full in the middle, fading to the ribbon's edge; written to `out`. */
export function flowAt(currents: readonly Current[], x: number, z: number, out: { x: number; z: number }): { x: number; z: number } {
  out.x = 0;
  out.z = 0;
  let best: number = FLOW.half;
  for (const c of currents) {
    for (let i = 0; i + 1 < c.points.length; i++) {
      const a = c.points[i]!;
      const b = c.points[i + 1]!;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      const t = ((x - a.x) * dx + (z - a.z) * dz) / (len * len);
      if (t < 0 || t > 1) continue;
      const d = Math.abs((x - a.x) * dz - (z - a.z) * dx) / len;
      if (d >= best) continue;
      best = d;
      const k = FLOW.push * (1 - (d / FLOW.half) ** 2);
      out.x = (dx / len) * k;
      out.z = (dz / len) * k;
    }
  }
  return out;
}

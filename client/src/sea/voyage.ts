import type { Circle } from '../world/layout';
import { Sail } from './boat-motion';
import { seaRoute, type Harbour, type Pose } from './ports';

/** Autopilot: how close a waypoint counts as passed, where docking starts, the open-water time a trip aims at (s) and the most time may speed up. */
export const VOYAGE = { reach: 14, dock: 16, seconds: 10, maxWarp: 2.5 } as const;

/** A Go there trip: the sea route from where the boat is to port `to` (or to open water `stop` m short of `end`), the waypoint being steered for, and how fast time runs on it. */
export interface Voyage {
  readonly to: Harbour | null;
  readonly end?: { readonly x: number; readonly z: number; readonly stop: number };
  readonly route: readonly { readonly x: number; readonly z: number }[];
  leg: number;
  readonly warp: number;
}

/** The trip from the boat's pose to `to`'s mouth, round the islands in the way; a long one runs faster so it lasts about `VOYAGE.seconds`. */
export function planVoyage(from: Pose, to: Harbour, islands: readonly Circle[]): Voyage {
  const points = seaRoute(from, to.mouth, islands);
  let length = 0;
  for (let k = 1; k < points.length; k++) length += Math.hypot(points[k]!.x - points[k - 1]!.x, points[k]!.z - points[k - 1]!.z);
  return { to, route: points.slice(1), leg: 0, warp: Math.min(VOYAGE.maxWarp, Math.max(1, length / (Sail.boost * VOYAGE.seconds))) };
}

/** The trip from the boat's pose out to open water `stop` m short of (x, z) (a hub course placeholder), round the islands in the way. */
export function planVoyageTo(from: Pose, end: { x: number; z: number }, stop: number, islands: readonly Circle[]): Voyage {
  const back = Math.atan2(from.x - end.x, from.z - end.z);
  const points = seaRoute(from, { x: end.x, z: end.z, yaw: back }, islands);
  let length = 0;
  for (let k = 1; k < points.length; k++) length += Math.hypot(points[k]!.x - points[k - 1]!.x, points[k]!.z - points[k - 1]!.z);
  return { to: null, end: { x: end.x, z: end.z, stop }, route: points.slice(1), leg: 0, warp: Math.min(VOYAGE.maxWarp, Math.max(1, length / (Sail.boost * VOYAGE.seconds))) };
}

/** Where the autopilot steers from (x, z): the next waypoint (boost far from the port), or `dock` once at the mouth (at `end`'s stop: the helm goes back to the kid). */
export function steerVoyage(v: Voyage, x: number, z: number): { x: number; z: number; boost: boolean; dock: boolean } {
  const m = v.to ? v.to.mouth : v.end!;
  const dm = Math.hypot(m.x - x, m.z - z);
  if (dm < (v.to ? VOYAGE.dock : v.end!.stop)) return { x: 0, z: 0, boost: false, dock: true };
  while (v.leg < v.route.length - 1 && Math.hypot(v.route[v.leg]!.x - x, v.route[v.leg]!.z - z) < VOYAGE.reach) v.leg++;
  const p = v.route[v.leg]!;
  const d = Math.hypot(p.x - x, p.z - z) || 1;
  return { x: (p.x - x) / d, z: (p.z - z) / d, boost: dm > (v.to ? 40 : v.end!.stop + 25), dock: false };
}

/** Whether this frame's movement input (steer or throttle: keys or the touch stick) takes the helm from the autopilot; camera look never reaches it. */
export function takesHelm(input: { readonly x: number; readonly z: number } | null): boolean {
  return !!input && input.x * input.x + input.z * input.z > 0.04;
}

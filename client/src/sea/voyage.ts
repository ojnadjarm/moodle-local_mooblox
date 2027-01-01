import type { Circle } from '../world/layout';
import { Sail } from './boat-motion';
import { ROCK_KEEP } from './currents';
import { inBasin, PORT, portPoint, seaRoute, WALL, type Harbour, type Pose } from './ports';
import { toPort } from './harbour';

/** Autopilot: how close a waypoint counts as passed, how near a rock it sails along the edge, where docking starts, the open-water time a trip aims at (s) and the most time may speed up. */
export const VOYAGE = { reach: 14, rock: 4, dock: 16, seconds: 10, maxWarp: 2.5 } as const;

/** A point steered for; `r`: how close counts as passed, where `VOYAGE.reach` would cut a corner of a harbour wall. */
interface Waypoint {
  readonly x: number;
  readonly z: number;
  readonly r?: number;
}

/** What a boat under way goes round; `through`: the yaw a boat can sail through it along. */
export interface Rock extends Circle {
  readonly through?: number;
}

/** Whether (x, z) is under `c`, or so near it that the boat's ends could touch: from there it sails straight out first. */
const under = (c: Rock, x: number, z: number): boolean => c.through !== undefined && Math.hypot(c.x - x, c.z - z) < c.radius + 3;

/** Where a boat deep in the Lobby's lagoon (less than `deep` out) turns to the mouth: from the slip on its axis, from the right past the pier, from the left past the landing. */
const CLEAR = { u: 36, right: 12, left: -22, deep: 30 } as const;

/** The way out of the port of `ports` the boat at `from` is in: onto the slip axis past the piers, out between the towers; and the pose at its mouth. From inside one of `rocks` straight out the way it looks; empty when it is in neither. */
function wayOut(from: Pose, ports: readonly Harbour[], rocks: readonly Rock[]): { via: Waypoint[]; from: Pose } {
  const h = ports.find((p) => inBasin(p, from.x, from.z));
  if (!h) {
    const arch = rocks.find((c) => under(c, from.x, from.z));
    if (!arch) return { via: [], from };
    const off = { x: from.x - arch.x, z: from.z - arch.z };
    let [dx, dz] = [Math.sin(arch.through!), Math.cos(arch.through!)];
    let along = off.x * dx + off.z * dz;
    // Beside it, past a pillar: away to that side.
    if (Math.abs(off.x * dz - off.z * dx) > Math.max(Math.abs(along), arch.radius / 2)) [dx, dz, along] = [dz, -dx, off.x * dz - off.z * dx];
    const side = Math.sign(Math.abs(along) > 3 ? along : Math.sin(from.yaw) * dx + Math.cos(from.yaw) * dz) || 1;
    const reach = arch.radius + ROCK_KEEP + 1;
    const out = { x: arch.x + dx * side * reach, z: arch.z + dz * side * reach };
    return { via: [{ x: from.x, z: from.z }, { ...out, r: 5 }], from: { ...out, yaw: Math.atan2(dx * side, dz * side) } };
  }
  const l = toPort(h, from.x, from.z);
  const lobby = h.kind === 'lobby';
  const off = Math.abs(l.v) > 3;
  const axis = { ...(lobby ? portPoint(h, CLEAR.u, !off ? 0 : l.v > 0 ? CLEAR.right : CLEAR.left) : portPoint(h, Math.max(PORT.tip + 6, Math.min(WALL.u - 11, l.u)), 0)), r: 3 };
  return { via: [{ x: from.x, z: from.z }, ...((lobby ? l.u < CLEAR.deep : off || l.u < PORT.tip) ? [axis] : []), { x: h.mouth.x, z: h.mouth.z, r: 5 }], from: h.mouth };
}

/** The towers of every harbour wall: what a boat that cuts a corner steers along, as along a rock. */
const towers = (ports: readonly Harbour[]): Circle[] => ports.filter((h) => h.kind === 'walled').flatMap((h) => [-1, 1].map((side) => ({ ...portPoint(h, WALL.u, side * WALL.v), radius: WALL.r + 2 })));

/** A Go there trip: the sea route from where the boat is to port `to` (or to open water `stop` m short of `end`), the waypoint being steered for, and how fast time runs on it. */
export interface Voyage {
  readonly to: Harbour | null;
  readonly end?: { readonly x: number; readonly z: number; readonly stop: number };
  readonly route: readonly Waypoint[];
  readonly rocks: readonly Rock[];
  leg: number;
  readonly warp: number;
}

/** The trip from the boat's pose to `to`'s mouth, out of the port it is in and round the islands and `rocks` in the way; a long one runs faster so it lasts about `VOYAGE.seconds`. */
export function planVoyage(boat: Pose, to: Harbour, islands: readonly Circle[], ports: readonly Harbour[], rocks: readonly Rock[] = []): Voyage {
  const { via, from } = wayOut(boat, ports, rocks);
  const points: Waypoint[] = [...via, ...seaRoute(from, to.mouth, islands, ports, undefined, rocks)];
  let length = 0;
  for (let k = 1; k < points.length; k++) length += Math.hypot(points[k]!.x - points[k - 1]!.x, points[k]!.z - points[k - 1]!.z);
  return { to, route: points.slice(1), rocks: [...rocks, ...towers(ports)], leg: 0, warp: Math.min(VOYAGE.maxWarp, Math.max(1, length / (Sail.boost * VOYAGE.seconds))) };
}

/** The trip from the boat's pose out to open water `stop` m short of (x, z) (a hub course placeholder), round the islands and `rocks` in the way. */
export function planVoyageTo(boat: Pose, end: { x: number; z: number }, stop: number, islands: readonly Circle[], ports: readonly Harbour[], rocks: readonly Rock[] = []): Voyage {
  const { via, from } = wayOut(boat, ports, rocks);
  const back = Math.atan2(from.x - end.x, from.z - end.z);
  const points: Waypoint[] = [...via, ...seaRoute(from, { x: end.x, z: end.z, yaw: back }, islands, ports, undefined, rocks)];
  let length = 0;
  for (let k = 1; k < points.length; k++) length += Math.hypot(points[k]!.x - points[k - 1]!.x, points[k]!.z - points[k - 1]!.z);
  return { to: null, end: { x: end.x, z: end.z, stop }, route: points.slice(1), rocks: [...rocks, ...towers(ports)], leg: 0, warp: Math.min(VOYAGE.maxWarp, Math.max(1, length / (Sail.boost * VOYAGE.seconds))) };
}

/** The way the water shows from the boat to `to`'s berth, or to a spot on the open sea: the autopilot's route, but from the boat itself and on past the mouth. */
export function seaWay(boat: Pose, to: Harbour | { readonly x: number; readonly z: number }, islands: readonly Circle[], ports: readonly Harbour[], rocks: readonly Rock[] = []): { x: number; z: number }[] {
  const h = 'mouth' in to ? to : null;
  const berth = h ? [portPoint(h, PORT.tip - 2, 0)] : [];
  if (h && inBasin(h, boat.x, boat.z)) {
    const l = toPort(h, boat.x, boat.z);
    return [boat, ...(Math.abs(l.v) > 3 && l.u > PORT.tip ? [portPoint(h, Math.max(PORT.tip + 4, l.u - Math.abs(l.v)), 0)] : []), ...berth];
  }
  const { via, from } = wayOut(boat, ports, rocks);
  const end = h ? h.mouth : { x: to.x, z: to.z, yaw: Math.atan2(from.x - to.x, from.z - to.z) };
  return [...via, ...seaRoute(from, end, islands, ports, via.length ? undefined : 0, rocks), ...berth];
}

/** The heading (wx, wz), or where a rock lies close ahead the one along its edge, the more off it the nearer it is. */
function alongRocks(x: number, z: number, wx: number, wz: number, rocks: readonly Rock[]): { x: number; z: number } {
  for (const c of rocks) {
    const [dx, dz] = [c.x - x, c.z - z];
    const d = Math.hypot(dx, dz);
    if (d > c.radius + VOYAGE.rock || dx * wx + dz * wz <= 0 || under(c, x, z)) continue;
    const side = dx * wz - dz * wx < 0 ? -1 : 1;
    const bear = (c.radius + VOYAGE.rock - d) / VOYAGE.rock;
    const len = d * Math.hypot(1, bear);
    [wx, wz] = [(-dz * side - dx * bear) / len, (dx * side - dz * bear) / len];
  }
  return { x: wx, z: wz };
}

/** Where the autopilot steers from (x, z): the next waypoint (boost far from any port), or `dock` once at the mouth (at `end`'s stop: the helm goes back to the kid). */
export function steerVoyage(v: Voyage, x: number, z: number): { x: number; z: number; boost: boolean; dock: boolean } {
  const m = v.to ? v.to.mouth : v.end!;
  const dm = Math.hypot(m.x - x, m.z - z);
  if ((v.to && inBasin(v.to, x, z)) || dm < (v.to ? VOYAGE.dock : v.end!.stop)) return { x: 0, z: 0, boost: false, dock: true };
  while (v.leg < v.route.length - 1 && Math.hypot(v.route[v.leg]!.x - x, v.route[v.leg]!.z - z) < (v.route[v.leg]!.r ?? VOYAGE.reach)) v.leg++;
  const p = v.route[v.leg]!;
  const d = Math.hypot(p.x - x, p.z - z) || 1;
  const way = alongRocks(x, z, (p.x - x) / d, (p.z - z) / d, v.rocks);
  return { ...way, boost: !p.r && dm > (v.to ? 40 : v.end!.stop + 25), dock: false };
}

/** Whether this frame's movement input (steer or throttle: keys or the touch stick) takes the helm from the autopilot; camera look never reaches it. */
export function takesHelm(input: { readonly x: number; readonly z: number } | null): boolean {
  return !!input && input.x * input.x + input.z * input.z > 0.04;
}

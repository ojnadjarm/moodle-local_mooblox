import { PORT_REACH, WATER_Y, type PortSite } from '../world/dressing';
import { openWay } from './currents';
import type { Circle, WorldLayout } from '../world/layout';

/**
 * A port's plan in its own frame (metres): `u` out from the rim along its yaw, `v` to the right. A cut-stone quay to `quay`,
 * a grand stair to a broad landing at `stageY` (`stage` its foot, `stageEnd` its sea edge, `stageHalf` its half width), two
 * piers `fingerHalf` wide either side of the slip out to round heads at `tip`, the boat moored bow to the island at `berth`,
 * the kid ashore at `step`, `stepV` aside of the bow,
 * the glide in and out on the slip axis at `mouth`, a breakwater on the left with the light.
 */
export const PORT = {
  quay: 5,
  stage: 8.4,
  stageEnd: 12.2,
  stageHalf: 6.6,
  tip: 20.6,
  finger: 3.7,
  fingerHalf: 1.2,
  step: 10.6,
  stepV: -1.9,
  berth: 15.9,
  mouth: 27,
  stageY: WATER_Y + 0.5,
  light: { u: 23, v: -26.5 },
} as const;

/** The round heads of the piers: their middle and radius. */
export const PIER_HEAD = { u: PORT.tip - 0.5, v: PORT.finger + 0.7, r: 1.9 } as const;

/** Half the quay's width (m): the plaza ports are the wider ones. */
export function quayHalf(big: boolean): number {
  return big ? 9.6 : 8.6;
}

/** Where the quay's back edge lies `v` m aside of the axis of a port on an island of `radius`: under the lawn's rim. */
export function quayBack(radius: number, v: number): number {
  return Math.sqrt(radius * radius - v * v) - radius - 0.5;
}

/** Whether (u, v) in port `h`'s frame is on its quay, off the island's own ground. */
export function onQuay(h: Pick<Harbour, 'radius' | 'big'>, u: number, v: number): boolean {
  return u <= PORT.quay && Math.abs(v) <= quayHalf(h.big) + 0.3 && Math.hypot(h.radius + u, v) > h.radius - 0.9;
}

type Spot = readonly [number, number];

/**
 * ROUGH: the rainbow's berth at the end of the dock's left arm (port space): its middle and radius, the way its rainbow leaves,
 * the keeper's step, the arm's middle line ([v, u] from, bend, to) and the rails on its rim (angles from out to sea to the
 * right, posts). At the lobby the dragon lies to the left, so the arm is straight and the rainbow leaves over the harbour mouth.
 */
export function LANDING(h: Pick<Harbour, 'radius'>): { u: number; v: number; r: number; out: { u: number; v: number }; keeper: { u: number; v: number }; arm: readonly [Spot, Spot, Spot]; rails: readonly (readonly [number, number, number])[] } {
  if (h.radius > 30) return { u: 18.4, v: -13.2, r: 4.2, out: { u: 0.8, v: -0.6 }, keeper: { u: 17.8, v: -10.6 }, arm: [[-12.4, 12.1], [-12.7, 13.4], [-12.9, 14.6]], rails: [[0.1, 0.85, 1], [3.7, 4.9, 2]] };
  return { u: 16, v: -13.2, r: 4.2, out: { u: -0.2, v: -0.98 }, keeper: { u: 16.5, v: -10.55 }, arm: [[-6.3, 10.5], [-8.6, 10.7], [-10.4, 13.2]], rails: [[-0.95, 1.55, 4], [3.1, 4.15, 2]] };
}

/** Hull clearance past a solid's own reach (the boat's half beam and a little). */
const HULL = 1.3;
/** Least water kept between a port's approach and any other island's rim. */
const APPROACH_CLEAR = 14;
/** Turns (rad) tried from a plaza's wanted bearing until its approach is open water. */
const TURNS = [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.2, -1.2, 1.6, -1.6, 2.1, -2.1, 2.6, -2.6, Math.PI];

/** A pose on the water: position and yaw (0 = +z). */
export interface Pose {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
}

/** One island's only port. */
export interface Harbour {
  readonly island: number;
  /** The island's radius (the breakwater starts on its beach). */
  readonly radius: number;
  /** The plaza ports are the big ones. */
  readonly big: boolean;
  /** Rim point the quay stands on, the yaw it faces out to sea, and the same as a dressing bearing (atan2(z, x)). */
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly bearing: number;
  /** The moored boat, bow to the island. */
  readonly berth: Pose;
  /** Where the kid stands to board and lands ashore (on the landing, by the bow). */
  readonly step: { readonly x: number; readonly z: number };
  /** On the slip axis past the pier heads, facing out: docking starts and casting off ends here. */
  readonly mouth: Pose;
  /** The lighthouse on the breakwater head. */
  readonly light: { readonly x: number; readonly z: number };
  /** Hull clearance circles: quay, landing, piers, breakwater. */
  readonly solids: Circle[];
}

/** A point `u` m out and `v` m to the right of a port's rim point. */
export function portPoint(h: Pick<Harbour, 'x' | 'z' | 'yaw'>, u: number, v: number): { x: number; z: number } {
  const s = Math.sin(h.yaw);
  const c = Math.cos(h.yaw);
  return { x: h.x + s * u + c * v, z: h.z + c * u - s * v };
}

/**
 * Where each island's port goes: a section island faces its plaza (its entry walk already runs that way); a plaza faces the
 * first section island it serves (else away from the home plaza), turned until its approach is open water.
 */
export function portSites(l: WorldLayout): PortSite[] {
  const all: Circle[] = [...l.hubs, ...l.zones];
  const out: PortSite[] = [];
  l.hubs.forEach((hub, i) => {
    const first = l.zones.find((z) => z.anchor === hub);
    const toward = first ?? (i === 0 ? null : { x: hub.x * 2 - l.hubs[0]!.x, z: hub.z * 2 - l.hubs[0]!.z });
    const want = toward ? Math.atan2(toward.z - hub.z, toward.x - hub.x) : 0;
    const turn = TURNS.find((t) => approachClear(all, i, want + t)) ?? 0;
    out.push({ island: i, bearing: want + turn });
  });
  l.zones.forEach((z, k) => out.push({ island: l.hubs.length + k, bearing: z.angle + Math.PI }));
  return out;
}

/** Whether the water from island i's rim out past its port's mouth along `bearing` keeps clear of every other island. */
function approachClear(all: readonly Circle[], i: number, bearing: number): boolean {
  const c = all[i]!;
  const ux = Math.cos(bearing);
  const uz = Math.sin(bearing);
  for (let t = c.radius; t <= c.radius + PORT_REACH + 8; t += 4) {
    const x = c.x + ux * t;
    const z = c.z + uz * t;
    if (all.some((o, j) => j !== i && Math.hypot(o.x - x, o.z - z) < o.radius + APPROACH_CLEAR)) return false;
  }
  return true;
}

/** The harbour of every port site, plazas first (index order). */
export function harbours(l: WorldLayout, sites: readonly PortSite[] = portSites(l)): Harbour[] {
  const all: Circle[] = [...l.hubs, ...l.zones];
  return sites.map((p) => {
    const c = all[p.island]!;
    const ux = Math.cos(p.bearing);
    const uz = Math.sin(p.bearing);
    const yaw = Math.atan2(ux, uz);
    const base = { x: c.x + ux * c.radius, z: c.z + uz * c.radius, yaw };
    const at = (u: number, v: number) => portPoint(base, u, v);
    const big = p.island < l.hubs.length;
    const solids: Circle[] = [];
    const ring = (u: number, v: number, r: number) => solids.push({ ...at(u, v), radius: r + HULL });
    const row = (u: number, half: number, r: number) => {
      const n = Math.ceil(half / 1.2);
      for (let k = 0; k <= n; k++) ring(u, -half + (2 * half * k) / n, r);
    };
    row(PORT.quay - 1, quayHalf(big) - 0.5, 1.6);
    row(PORT.stageEnd - 1.6, PORT.stageHalf - 1.2, 1.6);
    for (let u = PORT.stageEnd + 0.4; u <= PORT.tip - 2; u += 1.6) ring(u, PORT.finger, PORT.fingerHalf);
    ring(PIER_HEAD.u, PIER_HEAD.v, PIER_HEAD.r);
    const berth = LANDING(c);
    ring(berth.u, berth.v, berth.r);
    ring(berth.arm[1][1], berth.arm[1][0], 1.6);
    for (const b of breakwater(c.radius)) ring(b.u, b.v, b.r);
    return {
      island: p.island,
      radius: c.radius,
      big,
      ...base,
      bearing: p.bearing,
      berth: { ...at(PORT.berth, 0), yaw: wrap(yaw + Math.PI) },
      step: at(PORT.step, PORT.stepV),
      mouth: { ...at(PORT.mouth, 0), yaw },
      light: c.radius > 30 ? at(49, 24) : at(PORT.light.u, PORT.light.v),
      solids,
    };
  });
}

/** The breakwater's boulders in port space, from the beach of an island of `radius` round to the light's rock. */
export function breakwater(radius: number): { u: number; v: number; r: number }[] {
  const out: { u: number; v: number; r: number }[] = [];
  const v0 = -Math.min(15.5, radius * 0.92);
  const u0 = Math.sqrt(radius * radius - v0 * v0) - radius + 1;
  const n = 11;
  for (let k = 0; k <= n; k++) {
    const t = k / n;
    // A gentle arc out from the beach on the left, bowing towards the slip, ending under the light.
    const u = u0 + t * (PORT.light.u - u0);
    const v = v0 + t * (PORT.light.v - v0) + Math.sin(t * Math.PI) * 1.4;
    out.push({ u, v, r: k === n ? 2.8 : 1.5 + ((k * 7) % 3) * 0.25 });
  }
  return out;
}

export function wrap(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/** Open-water lead past a mouth before a route may turn (m). */
const LEAD = 20;

/** A sea route from one port mouth to another: straight out of the first, round the islands in the way, in on the second's axis. */
export function seaRoute(a: Pose, b: Pose, islands: readonly Circle[]): { x: number; z: number }[] {
  const a2 = { x: a.x + Math.sin(a.yaw) * LEAD, z: a.z + Math.cos(a.yaw) * LEAD };
  const b2 = { x: b.x + Math.sin(b.yaw) * LEAD, z: b.z + Math.cos(b.yaw) * LEAD };
  return [{ x: a.x, z: a.z }, ...openWay(a2, b2, islands), { x: b.x, z: b.z }];
}

/** Where port `h`'s keeper stands and faces (towards the boat's landing), and where a hop sets the kid down: the middle of the rainbow's berth, facing the way inland. */
export function keeperPoint(h: Pick<Harbour, 'x' | 'z' | 'yaw' | 'radius'>): { x: number; y: number; z: number; yaw: number; land: { x: number; z: number; yaw: number } } {
  const b = LANDING(h);
  const k = portPoint(h, b.keeper.u, b.keeper.v);
  const land = portPoint(h, b.u, b.v);
  return { ...k, y: PORT.stageY + 0.34, yaw: wrap(h.yaw + 0.9), land: { ...land, yaw: wrap(h.yaw + Math.atan2(-b.v, -b.u)) } };
}

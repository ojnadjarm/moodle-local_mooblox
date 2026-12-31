import { CatmullRomCurve3, Vector3 } from 'three';
import { quayHalf } from '../world/quay-edge';
import { DECK_Y, PORT_REACH, WATER_Y, type PortSite } from '../world/dressing';
import { openWay, type Shore } from './currents';
import type { Circle, WorldLayout } from '../world/layout';
import { LIGHTHOUSE } from './light-art';

/**
 * A port's plan in its own frame (metres): `u` out from the rim along its yaw, `v` to the right. A cut-stone quay to `quay`,
 * a grand stair to a broad landing at `stageY` (`stage` its foot, `stageEnd` its sea edge, `stageHalf` its half width), a
 * pier `fingerHalf` wide right of the slip out to a round head at `tip` (the small port has one on the left too), the boat
 * moored bow to the island at `berth`, the kid ashore at `step`, `stepV` aside of the bow. `mouth` and `light` are the small port's.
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
  light: { u: 26, v: -13 },
} as const;

/** The round heads of the piers: their middle and radius. */
export const PIER_HEAD = { u: PORT.tip - 0.5, v: PORT.finger + 0.7, r: 1.9 } as const;

/** Whether (u, v) in port `h`'s frame is on its quay, off the island's own ground. */
export function onQuay(h: Pick<Harbour, 'radius' | 'big'>, u: number, v: number): boolean {
  return u <= PORT.quay && Math.abs(v) <= quayHalf(h.big) + 0.3 && Math.hypot(h.radius + u, v) > h.radius - 0.9;
}

/**
 * A section's and a course's main port: a round wall with a tower either side of its mouth and the rainbow's landing left of the
 * slip. The Lobby's has the landing, the open sea for a mouth and no wall. The further plazas of a big course keep the small port.
 */
export type PortKind = 'walled' | 'lobby' | 'small';

/** The walled port (port space): its towers' middles and radius, the wall's half width and top, how wide its water is, its mouth's middle. */
export const WALL = { u: 41, v: 11.5, r: 4.3, half: 1.6, top: WATER_Y + 1.9, wide: 24.5, mouth: 49 } as const;
/** The stump the right arm of the wall ends in. */
export const STUMP = { u: 8, v: 21, r: 2.9 } as const;

/** The top of the towers at its mouth, how far what stands on them turns towards the way in (rad), and the guardians' bowls: metres before the tower's middle, the lip's height. */
export const MOUTH = { top: WATER_Y + 4.6, turn: 0.34, bowl: { z: 3.4, y: WATER_Y + 5.6 } } as const;

/** A point `z` m before the middle of the tower on `side` (-1 left), the way what stands on it looks, `x` m to that side's right (port space). */
export function onTower(side: -1 | 1, x: number, z: number): UV {
  const [s, c] = [Math.sin(-side * MOUTH.turn), Math.cos(MOUTH.turn)];
  return { u: WALL.u + c * z - s * x, v: side * WALL.v + s * z + c * x };
}

/** The wall's middle line on `side` (-1 left, from the beach of an island of `radius`; 1 right, from its stump) to its tower: about `step` m between points. */
export function wallLine(radius: number, side: -1 | 1, step: number): { u: number; v: number }[] {
  const v0 = Math.min(17, radius * 0.88);
  const from: [number, number][] = side < 0 ? [[v0, Math.sqrt(radius ** 2 - v0 ** 2) - radius + 0.5], [20.6, 6]] : [[21, 9]];
  const curve = new CatmullRomCurve3([...from, [22.4, 17], [20.4, 28], [15.8, 36], [WALL.v + 2, WALL.u - 1]].map(([v, u]) => new Vector3(v! * side, 0, u)));
  return curve.getSpacedPoints(Math.round(curve.getLength() / step)).map((p) => ({ u: p.z, v: p.x }));
}

type UV = { readonly u: number; readonly v: number };

/**
 * The rainbow's landing at the end of the dock's left arm (port space): its middle and radius, the way its rainbow leaves, the
 * way a kid come down it faces (inland, the rainbow well to the side of the view), the keeper's step, the arm's middle line (from the stage, its bend, to the landing) and the rails on its rim (angles from out to
 * sea to the right, posts).
 */
export interface Landing extends UV {
  readonly r: number;
  readonly out: UV;
  readonly face: UV;
  readonly keeper: UV;
  readonly arm: readonly [UV, UV, UV];
  readonly rails: readonly (readonly [number, number, number])[];
}

const LANDINGS: Readonly<Record<PortKind, Landing | null>> = {
  walled: { u: 16, v: -13.2, r: 4.2, out: { u: -0.2, v: -0.98 }, face: { u: -0.77, v: 0.64 }, keeper: { u: 16.5, v: -10.55 }, arm: [{ u: 10.5, v: -6.3 }, { u: 10.7, v: -8.6 }, { u: 13.2, v: -10.4 }], rails: [[-0.95, 1.55, 4], [3.1, 4.15, 2]] },
  // The dragon sleeps to the left of the Lobby's port, so its rainbow leaves over the open water.
  lobby: { u: 18.4, v: -13.2, r: 4.2, out: { u: 0.8, v: -0.6 }, face: { u: -0.9, v: -0.43 }, keeper: { u: 17.8, v: -10.6 }, arm: [{ u: 10.5, v: -6.3 }, { u: 10.6, v: -10 }, { u: 14.4, v: -12.2 }], rails: [[0.1, 0.85, 1], [3.7, 4.9, 2]] },
  small: null,
};
export const landingOf = (h: Pick<Harbour, 'kind'>): Landing | null => LANDINGS[h.kind];

/** The arm's half width, and its middle line at `t` (0 the stage, 1 the landing). */
export const ARM_HALF = 1.45;
export function armAt({ arm: [a, b, c] }: Landing, t: number): UV {
  const [p, q, r] = [(1 - t) ** 2, 2 * t * (1 - t), t * t];
  return { u: p * a.u + q * b.u + r * c.u, v: p * a.v + q * b.v + r * c.v };
}

/** Whether (u, v) in port `h`'s frame is on the rainbow's landing, or on the arm out to it. */
export function onLanding(h: Pick<Harbour, 'kind'>, u: number, v: number): 'landing' | 'arm' | null {
  const l = landingOf(h);
  if (!l) return null;
  if (Math.hypot(u - l.u, v - l.v) < l.r + 0.3) return 'landing';
  return [0, 0.25, 0.5, 0.75, 1].some((t) => Math.hypot(u - armAt(l, t).u, v - armAt(l, t).v) < ARM_HALF + 0.3) ? 'arm' : null;
}

/** The small port's hop stand: the keeper's on the quay's left wing (port space): his spot at the counter's inner end (his umbrella swings outward, off the gate), the floor's centre and rise. */
export const STAND = { u: 1.1, v: -3.95, floor: -4.425, rise: 0.1 } as const;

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
  readonly kind: PortKind;
  /** Rim point the quay stands on, the yaw it faces out to sea, and the same as a dressing bearing (atan2(z, x)). */
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly bearing: number;
  /** The moored boat, bow to the island. */
  readonly berth: Pose;
  /** Where the kid stands to board and lands ashore (on the landing, by the bow). */
  readonly step: { readonly x: number; readonly z: number };
  /** On the slip axis past the pier heads or between the towers, facing out: docking starts and casting off ends here. */
  readonly mouth: Pose;
  /** Metres from the rim out to the mouth. */
  readonly reach: number;
  /** The port's light: the lamp or bowl on the left tower, the lamp of the lighthouse on a breakwater's head. */
  readonly light: { readonly x: number; readonly y: number; readonly z: number };
  /** Hull clearance circles: quay, stage, piers, landing, wall or breakwater. */
  readonly solids: Circle[];
}

/** A point `u` m out and `v` m to the right of a port's rim point. */
export function portPoint(h: Pick<Harbour, 'x' | 'z' | 'yaw'>, u: number, v: number): { x: number; z: number } {
  const s = Math.sin(h.yaw);
  const c = Math.cos(h.yaw);
  return { x: h.x + s * u + c * v, z: h.z + c * u - s * v };
}

/** Whether (x, z) is on the water inside port `h`'s wall, or in the gap between its towers. */
export function inBasin(h: Harbour, x: number, z: number): boolean {
  if (h.kind !== 'walled') return false;
  const [dx, dz] = [x - h.x, z - h.z];
  const u = dx * Math.sin(h.yaw) + dz * Math.cos(h.yaw);
  const v = Math.abs(dx * Math.cos(h.yaw) - dz * Math.sin(h.yaw));
  if (u < 0 || u > WALL.u + WALL.r) return false;
  const [a, b] = [Math.max(28, Math.min(WALL.u, u)), WALL.u];
  // Straight from the wall's widest (v 20.4 at u 28) to the towers.
  return v < (u < 28 ? 20.4 : 20.4 + ((WALL.v - 20.4) * (a - 28)) / (b - 28));
}

/** The circle round a walled port (port space), from the quay to the guardians' faces. */
export const HARBOUR_DISC = { u: 25, v: 0, r: 28 } as const;

/** The walls of `ports` as discs a route goes round. */
const wallDiscs = (ports: readonly Harbour[]): Shore[] => ports.filter((h) => h.kind === 'walled').map((h) => ({ ...portPoint(h, 21, 0), radius: 27, wall: true }));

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
    // Only the Lobby's island is this large among the plazas.
    const kind: PortKind = big && p.island > 0 ? 'small' : big && c.radius > 30 ? 'lobby' : 'walled';
    const reach = kind === 'walled' ? WALL.mouth : PORT.mouth;
    const solids: Circle[] = [];
    const ring = (u: number, v: number, r: number) => solids.push({ ...at(u, v), radius: r + HULL });
    const row = (u: number, half: number, r: number) => {
      const n = Math.ceil(half / 1.2);
      for (let k = 0; k <= n; k++) ring(u, -half + (2 * half * k) / n, r);
    };
    row(PORT.quay - 1, quayHalf(big) - 0.5, 1.6);
    row(PORT.stageEnd - 1.6, PORT.stageHalf - 1.2, 1.6);
    for (const side of kind === 'small' ? [-1, 1] : [1]) {
      for (let u = PORT.stageEnd + 0.4; u <= PORT.tip - 2; u += 1.6) ring(u, side * PORT.finger, PORT.fingerHalf);
      ring(PIER_HEAD.u, side * PIER_HEAD.v, PIER_HEAD.r);
    }
    const landing = LANDINGS[kind];
    if (landing) {
      ring(landing.u, landing.v, landing.r);
      for (const t of [0.25, 0.5, 0.75]) ring(armAt(landing, t).u, armAt(landing, t).v, ARM_HALF);
    }
    if (kind === 'walled') {
      for (const side of [-1, 1] as const) {
        for (const q of wallLine(c.radius, side, 2)) ring(q.u, q.v, WALL.half);
        ring(WALL.u, side * WALL.v, WALL.r);
      }
      ring(STUMP.u, STUMP.v, STUMP.r);
      // No boat squeezes in behind the landing.
      ring(landing!.u, -19, 1.5);
    } else for (const b of breakwater(c.radius, kind)) ring(b.u, b.v, b.r);
    const light = kind !== 'walled' ? { ...LIGHTS[kind], y: LIGHT_FOOT + LIGHTHOUSE.lampY } : big ? { u: WALL.u, v: -WALL.v, y: MOUTH.top + 1.9 } : { ...onTower(-1, 0, MOUTH.bowl.z), y: MOUTH.bowl.y + 0.6 };
    return {
      island: p.island,
      radius: c.radius,
      big,
      kind,
      reach,
      ...base,
      bearing: p.bearing,
      berth: { ...at(PORT.berth, 0), yaw: wrap(yaw + Math.PI) },
      step: at(PORT.step, PORT.stepV),
      mouth: { ...at(reach, 0), yaw },
      light: { ...at(light.u, light.v), y: light.y },
      solids,
    };
  });
}

/** Where the lighthouse stands on a breakwater's head (the Lobby's leaves the landing its room), and its foot's height. */
export const LIGHTS = { small: PORT.light, lobby: { u: 20, v: -23 } } as const;

export const LIGHT_FOOT = WATER_Y - 0.4;

/** The breakwater's boulders in port space, from the beach of an island of `radius` round to the light's rock. */
export function breakwater(radius: number, kind: keyof typeof LIGHTS): { u: number; v: number; r: number }[] {
  const out: { u: number; v: number; r: number }[] = [];
  const v0 = -Math.min(15.5, radius * 0.92);
  const u0 = Math.sqrt(radius * radius - v0 * v0) - radius + 1;
  const n = 11;
  const light = LIGHTS[kind];
  for (let k = 0; k <= n; k++) {
    const t = k / n;
    // A gentle arc out from the beach on the left, bowing towards the slip, ending under the light.
    const u = u0 + t * (light.u - u0);
    const v = v0 + t * (light.v - v0) + Math.sin(t * Math.PI) * 1.4;
    out.push({ u, v, r: k === n ? 2.8 : 1.5 + ((k * 7) % 3) * 0.25 });
  }
  return out;
}

export function wrap(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/** Open-water lead past a mouth before a route may turn (m). */
const LEAD = 20;

/** A sea route from one port mouth to another: straight out of the first, round the islands and the walls of `ports` in the way, in on the second's axis. */
export function seaRoute(a: Pose, b: Pose, islands: readonly Circle[], ports: readonly Harbour[] = []): { x: number; z: number }[] {
  const a2 = { x: a.x + Math.sin(a.yaw) * LEAD, z: a.z + Math.cos(a.yaw) * LEAD };
  const b2 = { x: b.x + Math.sin(b.yaw) * LEAD, z: b.z + Math.cos(b.yaw) * LEAD };
  return [{ x: a.x, z: a.z }, ...openWay(a2, b2, [...islands, ...wallDiscs(ports)]), { x: b.x, z: b.z }];
}

/** The keeper's spot at the small port (port space): behind his stand's counter; `land` where a hop sets the kid down, at the counter. */
const KEEPER = { u: STAND.u, v: STAND.v, y: DECK_Y + STAND.rise, land: { u: STAND.u + 1.6, v: STAND.v } } as const;
/** How far (m) from the keeper a kid stops to talk on the landing. */
const TALK = 2;

/** Where port `h`'s keeper stands and faces, where a kid walks up to him, and where a hop sets one down: the sun in the landing's middle. */
export function keeperPoint(h: Pick<Harbour, 'x' | 'z' | 'yaw' | 'kind'>): Pose & { readonly y: number; readonly land: Pose; readonly talk: { readonly x: number; readonly z: number } } {
  const l = landingOf(h);
  if (!l) {
    const land = portPoint(h, KEEPER.land.u, KEEPER.land.v);
    return { ...portPoint(h, KEEPER.u, KEEPER.v), y: KEEPER.y, yaw: h.yaw, land: { ...land, yaw: wrap(h.yaw + Math.PI) }, talk: land };
  }
  // Before him, between the arm's end and the sun.
  const [du, dv] = [(l.arm[2].u + l.u) / 2 - l.keeper.u, (l.arm[2].v + l.v) / 2 - l.keeper.v];
  const d = TALK / Math.hypot(du, dv);
  return {
    ...portPoint(h, l.keeper.u, l.keeper.v),
    y: PORT.stageY + 0.34,
    yaw: wrap(h.yaw + 0.9),
    land: { ...portPoint(h, l.u, l.v), yaw: wrap(h.yaw + Math.atan2(l.face.v, l.face.u)) },
    talk: portPoint(h, l.keeper.u + du * d, l.keeper.v + dv * d),
  };
}

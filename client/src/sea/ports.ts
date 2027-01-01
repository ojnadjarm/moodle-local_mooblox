import { CatmullRomCurve3, Vector3 } from 'three';
import { quayHalf } from '../world/quay-edge';
import { PORT_REACH, WATER_Y, type PortSite } from '../world/dressing';
import { clearRun, openWay, ROCK_KEEP, roundRocks, type Shore } from './currents';
import type { Circle, WorldLayout } from '../world/layout';

/**
 * A port's plan in its own frame (metres): `u` out from the rim along its yaw, `v` to the right. A cut-stone quay to `quay`,
 * a grand stair to a broad landing at `stageY` (`stage` its foot, `stageEnd` its sea edge, `stageHalf` its half width), a
 * pier `fingerHalf` wide right of the slip out to a round head at `tip`, the boat moored bow to the island at `berth`, the kid
 * ashore at `step`, `stepV` aside of the bow. `mouth` is that of the Lobby's, past its lagoon.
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
  mouth: 60,
  stageY: WATER_Y + 0.5,
} as const;

/** The round head of the pier: its middle and radius. */
export const PIER_HEAD = { u: PORT.tip - 0.5, v: PORT.finger + 0.7, r: 1.9 } as const;

/** Whether (u, v) in port `h`'s frame is on its quay, off the island's own ground. */
export function onQuay(h: Pick<Harbour, 'radius' | 'big'>, u: number, v: number): boolean {
  return u <= PORT.quay && Math.abs(v) <= quayHalf(h.big) + 0.3 && Math.hypot(h.radius + u, v) > h.radius - 0.9;
}

/**
 * Every port of a course: a round wall with a tower either side of its mouth and the rainbow's landing left of the slip. The
 * Lobby's has the landing and lies in its island's lagoon, without a wall.
 */
export type PortKind = 'walled' | 'lobby';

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

const LANDINGS: Readonly<Record<PortKind, Landing>> = {
  walled: { u: 16, v: -13.2, r: 4.2, out: { u: -0.2, v: -0.98 }, face: { u: -0.77, v: 0.64 }, keeper: { u: 16.5, v: -10.55 }, arm: [{ u: 10.5, v: -6.3 }, { u: 10.7, v: -8.6 }, { u: 13.2, v: -10.4 }], rails: [[-0.95, 1.55, 4], [3.1, 4.15, 2]] },
  // The dragon sleeps to the left of the Lobby's port, so its rainbow leaves over the open water.
  lobby: { u: 18.4, v: -13.2, r: 4.2, out: { u: 0.8, v: -0.6 }, face: { u: -0.9, v: -0.43 }, keeper: { u: 17.8, v: -10.6 }, arm: [{ u: 10.5, v: -6.3 }, { u: 10.6, v: -10 }, { u: 14.4, v: -12.2 }], rails: [[0.1, 0.85, 1], [3.7, 4.9, 2]] },
};
export const landingOf = (h: Pick<Harbour, 'kind'>): Landing => LANDINGS[h.kind];

/** The arm's half width, and its middle line at `t` (0 the stage, 1 the landing). */
export const ARM_HALF = 1.45;
export function armAt({ arm: [a, b, c] }: Landing, t: number): UV {
  const [p, q, r] = [(1 - t) ** 2, 2 * t * (1 - t), t * t];
  return { u: p * a.u + q * b.u + r * c.u, v: p * a.v + q * b.v + r * c.v };
}

/** Whether (u, v) in port `h`'s frame is on the rainbow's landing, or on the arm out to it. */
export function onLanding(h: Pick<Harbour, 'kind'>, u: number, v: number): 'landing' | 'arm' | null {
  const l = landingOf(h);
  if (Math.hypot(u - l.u, v - l.v) < l.r + 0.3) return 'landing';
  return [0, 0.25, 0.5, 0.75, 1].some((t) => Math.hypot(u - armAt(l, t).u, v - armAt(l, t).v) < ARM_HALF + 0.3) ? 'arm' : null;
}

/** Hull clearance past a solid's own reach (the boat's half beam and a little). */
const HULL = 1.3;
/** How far the bow reaches past that clearance. */
const BOW = 2.3;
/** Metres of that left out on the landing's side. */
const NARROW = 1.2;
/** Least water kept between a port's approach and any other island's rim. */
const APPROACH_CLEAR = 14;
/** Turns (rad) tried from the main island's wanted bearing until its approach is open water. */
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
  /** The island's radius (the wall starts on its beach). */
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
  /** The port's light: the bowl on the left tower, the lamp of the Lobby's lighthouse. */
  readonly light: { readonly x: number; readonly y: number; readonly z: number };
  /** Hull clearance circles: quay, stage, pier, landing, wall or the lagoon's arm. */
  readonly solids: Circle[];
}

/** A point `u` m out and `v` m to the right of a port's rim point. */
export function portPoint(h: Pick<Harbour, 'x' | 'z' | 'yaw'>, u: number, v: number): { x: number; z: number } {
  const s = Math.sin(h.yaw);
  const c = Math.cos(h.yaw);
  return { x: h.x + s * u + c * v, z: h.z + c * u - s * v };
}

/** The Lobby's lagoon (port space): how far out it reaches, how wide it is to each side, and the head of the arm on its right. */
export const LAGOON = { u: PORT.mouth, v: 37, head: { u: 47.5, v: 26, r: 8 } } as const;

/** The Lobby's wharf left of the lagoon (port space): its middle line, half width and deck height, where its ramp ends, its wider end, and the fish hut's middle on a deck of its own. */
export const WHARF = { v: -26, half: 1.7, from: -8.6, ramp: -2.6, to: 28.4, y: -0.9, end: { from: 22.8, half: 2.7 }, hut: { u: 4, v: -32.2, half: 4.9, back: -34 } } as const;

/** Whether (x, z) is on the water inside port `h`'s wall or in the gap between its towers, or in the Lobby's lagoon. */
export function inBasin(h: Harbour, x: number, z: number): boolean {
  const [dx, dz] = [x - h.x, z - h.z];
  const u = dx * Math.sin(h.yaw) + dz * Math.cos(h.yaw);
  const v = Math.abs(dx * Math.cos(h.yaw) - dz * Math.sin(h.yaw));
  // Behind the wharf there is no way to the berth.
  const right = dx * Math.cos(h.yaw) - dz * Math.sin(h.yaw);
  if (h.kind === 'lobby' && u < WHARF.to + 4 && right < WHARF.v + WHARF.half) return false;
  if (h.kind === 'lobby') return u > 0 && u < LAGOON.u && v < (u < LAGOON.head.u ? LAGOON.v : LAGOON.head.v - LAGOON.head.r);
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
 * Where each island's port goes: a section island faces its plaza (its entry walk already runs that way); the main island faces the
 * first section island it serves, turned until its approach is open water; a further plaza has its water kept free (`makeRoom`).
 */
export function portSites(l: WorldLayout): PortSite[] {
  const all: Circle[] = [...l.hubs, ...l.zones];
  const first = l.zones.find((z) => z.anchor === l.hub);
  const want = first ? Math.atan2(first.z - l.hub.z, first.x - l.hub.x) : 0;
  const turn = TURNS.find((t) => approachClear(all, 0, want + t)) ?? 0;
  return [
    { island: 0, bearing: want + turn },
    ...l.hubs.slice(1).map((hub, k) => ({ island: k + 1, bearing: plazaBearing(l, hub) })),
    ...l.zones.map((z, k) => ({ island: l.hubs.length + k, bearing: z.angle + Math.PI })),
  ];
}

/** The way the port of further plaza `hub` faces, standing at `at`: its first section's, else away from the main island. */
export function plazaBearing(l: WorldLayout, hub: Circle, at: Circle = hub): number {
  const first = l.zones.find((z) => z.anchor === hub);
  return first ? wrap(first.angle) : Math.atan2(at.z - l.hub.z, at.x - l.hub.x);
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
    const kind: PortKind = big && c.radius > 30 ? 'lobby' : 'walled';
    const reach = kind === 'walled' ? WALL.mouth : PORT.mouth;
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
    const landing = LANDINGS[kind];
    ring(landing.u, landing.v, landing.r);
    for (const t of [0.25, 0.5, 0.75]) ring(armAt(landing, t).u, armAt(landing, t).v, ARM_HALF);
    if (kind === 'walled') {
      for (const side of [-1, 1] as const) {
        for (const q of wallLine(c.radius, side, 2)) ring(q.u, q.v, WALL.half);
        ring(WALL.u, side * WALL.v, WALL.r);
      }
      ring(STUMP.u, STUMP.v, STUMP.r);
      // No boat squeezes in behind the landing.
      ring(landing.u, -19, 1.5);
    } else {
      ring(LAGOON.head.u, LAGOON.head.v, LAGOON.head.r);
      // Room for the bow too: a boat meets the wharf head on, not alongside. Less of it to the landing's side, where the way out passes.
      const aside = WHARF.v - NARROW / 2;
      for (let u = -6; u < WHARF.end.from; u += 1.6) ring(u, aside, WHARF.half + BOW - NARROW / 2);
      ring(WHARF.to - WHARF.end.half, aside, WHARF.end.half + 0.55 + BOW - NARROW / 2);
      for (const [v, r] of [[-31, 4.9], [-35.5, 3.4], [-39, 1.6]] as const) ring(WHARF.hut.u, v, r + BOW);
    }
    const light = kind === 'lobby' ? LIGHT : { ...onTower(-1, 0, MOUTH.bowl.z), y: MOUTH.bowl.y + 0.6 };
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

/** Where the Lobby's harbour light stands, on the head of the lagoon's arm, and how high its lamp is. */
export const LIGHT = { u: 47.5, v: 24.5, y: 10.7 } as const;

export function wrap(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/** Open-water lead past a mouth before a route may turn (m). */
const LEAD = 20;

/** A sea route from one port mouth to another: straight out of the first for `lead` m (less where a rock lies there), round the islands, the walls of `ports` and the `rocks` in the way, in on the second's axis. */
export function seaRoute(a: Pose, b: Pose, islands: readonly Circle[], ports: readonly Harbour[] = [], lead = LEAD, rocks: readonly Circle[] = []): { x: number; z: number }[] {
  const ahead = (p: Pose, far: number): { x: number; z: number } => {
    const at = [1, 0.75, 0.5, 0.25, 0].map((k) => ({ x: p.x + Math.sin(p.yaw) * far * k, z: p.z + Math.cos(p.yaw) * far * k }));
    return at.find((q) => clearRun(p, q, rocks, ROCK_KEEP / 2))!;
  };
  const shores = [...islands, ...wallDiscs(ports)];
  const way = openWay(ahead(a, lead), ahead(b, LEAD), shores);
  return [{ x: a.x, z: a.z }, ...(rocks.length ? roundRocks(way, shores, rocks) : way), { x: b.x, z: b.z }];
}

/** How far (m) from the keeper a kid stops to talk on the landing. */
const TALK = 2;

/** Where port `h`'s keeper stands and faces, where a kid walks up to him, and where a hop sets one down: the sun in the landing's middle. */
export function keeperPoint(h: Pick<Harbour, 'x' | 'z' | 'yaw' | 'kind'>): Pose & { readonly y: number; readonly land: Pose; readonly talk: { readonly x: number; readonly z: number } } {
  const l = landingOf(h);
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

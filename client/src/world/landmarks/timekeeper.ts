import { Color, Matrix4, TorusGeometry, Vector3, type BufferGeometry } from 'three';
import { BRASS, dayTime, handsAt, INK, LIT, type Drive, type Part, type WorksSpot } from '../clockwork';
import { block, join, limb, loft, painted, skin, tag, type Paint } from '../loft';
import { Surface, type SurfaceId } from '../surfaces';
import type { Landmark, LandmarkBuilder } from './landmarks';
import { bakeAo, facet, lathe, plaque, prism, without } from './shapes';

/** The main island's clock tower: the Timekeeper, a stone wizard. His cloak is the tower, the works stand in its opening, he holds the clock, and the bell hangs from his hat. */

type P3 = readonly [number, number, number];
const STONE = { hi: 0xf8efdc, lo: 0xe6d6b8, skin: 0xf3dcc0, beard: 0xfffaf0 } as const;
const TEAL = { hi: 0x2fa39a, lo: 0x1f7a78 } as const;
const DARK = 0x2c3350;
const as = (s: SurfaceId, ...g: BufferGeometry[]): BufferGeometry[] => g.map((x) => tag(x, s));

/** A tooth's share of a wheel's pitch radius: wheels of any number of teeth mesh. */
const TOOTH = 0.0758;

/** A wheel of `teeth` round the origin, facing +z, a tooth on +x. */
export function gear(teeth: number, colour: number, d = 0.24): BufferGeometry[] {
  const pitch = teeth * TOOTH;
  const n = teeth * 4;
  const ring = (z: number): Vector3[] => Array.from({ length: n }, (_, i) => {
    const a = ((i - 0.5) / n) * Math.PI * 2;
    const q = pitch + (i % 4 < 2 ? 1.2 : -1.2) * TOOTH;
    return new Vector3(Math.cos(a) * q, Math.sin(a) * q, z);
  });
  const rim = skin([ring(-d / 2), ring(d / 2)], (_, m) => (m.z > 0.5 ? colour : BRASS.lo), 'last');
  const out = [rim, plaque(pitch * 0.66, 0.06, 10, BRASS.lo, 0, 0, d / 2)];
  for (let k = 0; k < 3; k++) out.push(without(block(pitch * 1.36, pitch * 0.18, 0.08, colour, 0, 0, d / 2 + 0.03), 0, 0, -1).rotateZ((k * Math.PI) / 3));
  out.push(plaque(pitch * 0.22, 0.2, 8, BRASS.hi, 0, 0, d / 2));
  return out;
}

/** The cloak's radius at height `y`. */
const CLOAK: readonly (readonly [number, number])[] = [[0.7, 2.9], [1.5, 2.78], [3.6, 2.5], [6, 2.25], [8.5, 2.1], [10.1, 2.1], [11.7, 2.15], [12.8, 1.85], [13.5, 1.15]];
const radius = (y: number): number => {
  const k = Math.max(1, CLOAK.findIndex(([h]) => h >= y));
  const [[y0, r0], [y1, r1]] = [CLOAK[k - 1]!, CLOAK[k]!];
  return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
};
/** Half width of the opening at height `y`: a tall pointed arch. */
const gap = (y: number): number => (y < 4.8 ? 1.42 : 1.42 * Math.sqrt(Math.max(0, 1 - ((y - 4.8) / 3.7) ** 2)));
const SIDES = 14;
/** How much taller the cloak stands than the figure was drawn: all over the arch goes up by it. */
const UP = 1.9;
const lift = (g: BufferGeometry): BufferGeometry => g.translate(0, UP, 0);

/** The dial: its middle, radius and lean towards the plaza. */
const DIAL = { y: 8.45, z: 2.75, r: 1.85, lean: 0.16 } as const;
const onDial = (g: BufferGeometry): BufferGeometry => g.rotateX(DIAL.lean).translate(0, DIAL.y, DIAL.z);

function cloak(): BufferGeometry[] {
  const out: BufferGeometry[] = [];
  const edge: P3[][] = [[], []];
  const ys = [0.7, 1.35, 2.3, 3.25, 4.2, 5.15, 6.1, 7.0, 7.8, 8.5, 9.6, 10.7, 11.8, 12.8, 13.5];
  // Courses of cut stone, open in front as far as the arch.
  const ring = (y: number, grow: number): Vector3[] => {
    const r = radius(y) + grow;
    const a = Math.asin(Math.min(1, gap(y) / r));
    return Array.from({ length: SIDES + 1 }, (_, i) => {
      const t = Math.PI / 2 + a + ((2 * Math.PI - 2 * a) * i) / SIDES;
      return new Vector3(Math.cos(t) * r, y, Math.sin(t) * r);
    });
  };
  for (let k = 0; k + 1 < ys.length; k++) {
    const [lo, hi] = [ring(ys[k]!, 0), ring(ys[k + 1]!, 0)];
    const colour: Paint = k === 0 ? TEAL.lo : k % 2 ? STONE.lo : STONE.hi;
    for (let i = 0; i < SIDES; i++) out.push(...as(Surface.rock, wall(lo[i]!, lo[i + 1]!, hi[i + 1]!, hi[i]!, colour as number)));
    if (ys[k]! < 8.5) {
      const p = [ring(ys[k]!, 0.1), ring(ys[k + 1]!, 0.1)];
      if (!k) edge[0]!.push(xyz(p[0]![0]!)), edge[1]!.push(xyz(p[0]![SIDES]!));
      edge[0]!.push(xyz(p[1]![0]!)), edge[1]!.push(xyz(p[1]![SIDES]!));
    }
  }
  // The arch's brass hem, one piece up and over.
  const hem = [...edge[1]!, ...edge[0]!.slice(0, -1).reverse()];
  out.push(limb(hem.map(([x, y, z]) => [x, y, z, 0.17] as const), BRASS.mid, 5));
  // The recess the works stand in: dark walls from the arch's edge back, a stone floor.
  const back = (q: P3): Vector3 => new Vector3(q[0], q[1], 0.35);
  const inward = (q: P3[], colour: number): BufferGeometry => {
    const v = q.map((e) => new Vector3(...e));
    return face([v[0]!, v[1]!, back(q[1]!), back(q[0]!)], new Vector3(0, 4.4, 1.4), colour);
  };
  for (let k = 0; k + 1 < edge[0]!.length; k++) for (const e of edge) out.push(inward([e[k]!, e[k + 1]!], DARK));
  for (let k = 0; k + 1 < edge[0]!.length; k++) out.push(face([back(edge[0]![k]!), back(edge[1]![k]!), back(edge[1]![k + 1]!), back(edge[0]![k + 1]!)], new Vector3(0, 4.4, 1.4), 0x3a4468));
  out.push(face([...edge.map((e) => new Vector3(...e[0]!)), back(edge[1]![0]!), back(edge[0]![0]!)], new Vector3(0, 4.4, 1.4), STONE.lo));
  return out;
}

const xyz = (v: Vector3): P3 => [v.x, v.y, v.z];

/** A flat four-cornered face turned towards `to`. */
function face(q: readonly Vector3[], to: Vector3, colour: number): BufferGeometry {
  const n = q[1]!.clone().sub(q[0]!).cross(q[2]!.clone().sub(q[0]!));
  const [a, b, c, d] = n.dot(to.clone().sub(q[0]!)) < 0 ? [...q].reverse() : q;
  const k = new Color(colour);
  const v = [a!, b!, c!, a!, c!, d!];
  return painted(v.flatMap((e) => [e.x, e.y, e.z]), v.flatMap(() => [k.r, k.g, k.b]));
}

/** One stone of a course, facing away from the tower's axis. */
function wall(a: Vector3, b: Vector3, c: Vector3, d: Vector3, colour: number): BufferGeometry {
  return face([a, b, c, d], new Vector3((a.x + b.x) * 5, a.y, (a.z + b.z) * 5), colour);
}

/** The wheels in his cloak: teeth, colour and axis; the great one drives the two below it. */
const WHEELS = [[12, BRASS.mid, 0, 6.45], [8, BRASS.hi, -0.62, 5.065], [7, 0xc98a4a, 0.7, 5.19]] as const;

/** How far wheel `i` has turned when the great wheel has turned `a`: tooth in gap. */
export function meshed(i: number, a: number): number {
  const [[great, , x0, y0], [teeth, , x, y]] = [WHEELS[0], WHEELS[i]!];
  const at = Math.atan2(y - y0, x - x0);
  return i ? at + Math.PI - Math.PI / teeth + ((at - a) * great) / teeth : a;
}

/** The setting wheel on his cloak beside the arch, within a hand's reach, and the pinion above it that leads in: how far round from the front, height, teeth. */
const SET = { at: 0.92, y: 1.72, r: 3.02, teeth: 9, pinion: 5, up: 1.15 } as const;
const settingAt = (): Matrix4 => new Matrix4().makeRotationY(SET.at).multiply(new Matrix4().makeTranslation(0, SET.y, SET.r));
const PINION = new Vector3(Math.cos(SET.up), Math.sin(SET.up), 0).multiplyScalar((SET.teeth + SET.pinion) * TOOTH);
const axle = (len: number): BufferGeometry => prism(0.09, 0.09, len, 6, BRASS.lo).rotateX(Math.PI / 2).translate(0, 0, -len / 2);

/** Where his setting wheel is in the world: its middle, where a hand stands before it, and where a drop gets stuck between its teeth. */
export function settingWheel(w: Pick<WorksSpot, 'x' | 'y' | 'z' | 'yaw'>): Record<'at' | 'stand' | 'drop', Vector3> {
  const m = new Matrix4().makeRotationY(w.yaw).setPosition(w.x, w.y, w.z).multiply(settingAt());
  const to = (x: number, y: number, z: number): Vector3 => new Vector3(x, y, z).applyMatrix4(m);
  const k = SET.teeth / (SET.teeth + SET.pinion);
  return { at: to(0, 0, 0), stand: to(0, 0, 1.15).setY(w.y), drop: to(PINION.x * k, PINION.y * k, 0.24) };
}

/** The pendulum, hung from its own top. */
const pendulum = (): BufferGeometry[] => [
  without(block(0.13, 4.5, 0.1, BRASS.hi, 0, -2.25, 0), 0, 0, -1), plaque(0.72, 0.22, 14, BRASS.mid, 0, -4.4, 0.02), plaque(0.52, 0.3, 14, BRASS.hi, 0, -4.4, 0.02), plaque(0.2, 0.38, 8, TEAL.hi, 0, -4.4, 0.02),
];

/** The clock without its hands, as a great pocket watch in both hands. */
function dial(): BufferGeometry[] {
  const { r } = DIAL;
  const out = [plaque(r + 0.28, 0.5, 20, BRASS.mid, 0, 0, -0.1), plaque(r + 0.08, 0.56, 20, TEAL.hi, 0, 0, -0.08), plaque(r - 0.1, 0.62, 20, 0xfffdf5, 0, 0, -0.06)];
  for (let k = 0; k < 12; k++) {
    const big = k % 3 === 0;
    out.push(without(block(big ? 0.2 : 0.11, big ? 0.42 : 0.24, 0.05, big ? INK : TEAL.lo, 0, r - (big ? 0.4 : 0.32), 0.27), 0, 0, -1).rotateZ((-k / 6) * Math.PI));
  }
  return out.map(onDial);
}

/** A clock hand pointing at twelve, its axis at the origin. */
const hand = (len: number, w: number): BufferGeometry =>
  without(skin([0, 0.07].map((z) => [[-w * 0.6, -0.28], [w * 0.6, -0.28], [w, len * 0.55], [0, len], [-w, len * 0.55]].map(([x, y]) => new Vector3(x, y, z))), INK), 0, 0, -1);

/** Sleeves from the shoulders round to the clock, their brass cuffs, and four stone fingers over each side of its rim. */
function arms(): BufferGeometry[] {
  const out: BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    out.push(...as(Surface.rock, limb([[s * 1.35, 10.75, -0.1, 0.8], [s * 2.55, 9.6, 0.1, 1.0], [s * 3.1, 8.0, 0.75, 1.02], [s * 2.75, 7.45, 1.7, 0.98]], (_, n) => (n.y > 0.1 ? STONE.hi : STONE.lo), 7)));
    out.push(limb([[s * 2.83, 7.52, 1.5, 1.08], [s * 2.68, 7.4, 1.86, 1.1]], BRASS.mid, 7));
    out.push(limb([[s * 2.7, 7.42, 1.8, 0.55], [s * 2.25, 7.55, 2.5, 0.52]], STONE.skin, 6));
    for (let k = 0; k < 4; k++) {
      const a = -0.62 + k * 0.27;
      const at = (q: number, z: number): P3 => [s * Math.cos(a) * q, DIAL.y + Math.sin(a) * q - z * 0.16, DIAL.z + z];
      out.push(limb([[...at(DIAL.r + 0.5, -0.1), 0.23], [...at(DIAL.r + 0.34, 0.3), 0.23], [...at(DIAL.r - 0.16, 0.36), 0.17]], k % 2 ? STONE.skin : 0xf2dcbd, 5));
    }
  }
  return out;
}

/** The head: brows, nose, a moustache over a beard that runs down behind the clock. */
function head(): BufferGeometry[] {
  const out: BufferGeometry[] = [
    loft([{ z: -1.2, y: 12.4, w: 1.15, h: 1.15 }, { z: 0.5, y: 12.4, w: 1.4, h: 1.25 }, { z: 1.15, y: 12.4, w: 1.15, h: 1.05 }], STONE.skin),
    // Nose.
    skin([[[-0.2, 12.95, 1.1], [0.2, 12.95, 1.1], [0.2, 12.9, 1.3], [-0.2, 12.9, 1.3]], [[-0.42, 12.0, 1.1], [0.42, 12.0, 1.1], [0.34, 12.05, 1.95], [-0.34, 12.05, 1.95]]].map((r) => r.map((q) => new Vector3(...(q as [number, number, number])))), 0xdcb48f),
  ];
  // White hair down the back, over the collar.
  out.push(...as(Surface.rock, loft([{ z: -1.5, y: 12.1, w: 0.95, h: 1.2 }, { z: -1.0, y: 12.2, w: 1.35, h: 1.3 }, { z: 0.1, y: 12.35, w: 1.5, h: 1.15 }], STONE.beard), limb([[0, 12, -1.35, 1.1, 0.5], [0, 11, -1.95, 1.0, 0.5], [0, 9.6, -2.3, 0.62, 0.6], [0, 8.95, -2.3, 0.4, 0.8], [0, 8.4, -2.35, 0.55, 0.7], [0, 7.2, -2.4, 0.06]], STONE.beard, 6)));
  out.push(limb([[0, 9.1, -2.3, 0.52, 0.85], [0, 8.8, -2.3, 0.52, 0.85]], BRASS.mid, 6));
  // The beard in three locks, parted round the clock's top.
  for (const [x, y, w] of [[0, 9.9, 0.75], [-0.85, 10.2, 0.6], [0.85, 10.2, 0.6]] as const) out.push(...as(Surface.rock, limb([[x * 0.75, 11.95, 1.1, w * 0.8, 0.7], [x * 1.15, 11.1, 1.65, w, 0.7], [x * 1.4, y, 1.95, w * 0.35, 0.7]], (_, n) => (n.y > -0.2 ? STONE.beard : 0xe4dccb), 6)));
  for (const s of [-1, 1]) {
    out.push(limb([[s * 0.1, 11.92, 1.75, 0.3], [s * 0.85, 11.75, 1.7, 0.3], [s * 1.5, 11.95, 1.3, 0.2], [s * 1.75, 12.25, 1.1, 0.03]], STONE.beard, 6));
    out.push(block(0.95, 0.3, 0.5, STONE.beard, 0, 0, 0).rotateZ(-s * 0.14).translate(s * 0.72, 12.97, 1.32));
    out.push(block(0.62, 0.2, 0.18, 0xdcb48f, s * 0.62, 12.8, 1.21), plaque(0.17, 0.2, 8, INK, s * 0.58, 12.56, 1.2));
  }
  return out;
}

/** The hat: a brim, a cone that bends over at the tip, its brass band. */
function hat(): BufferGeometry[] {
  const roof: Paint = (_, n) => (n.y > 0.12 ? TEAL.hi : TEAL.lo);
  return [
    ...as(Surface.roof, lathe([[0, 0.12], [1.5, 0.1], [2.95, -0.32], [3.0, -0.18], [1.6, 0.42], [0, 0.5]], 12, TEAL.hi, 0, 13.35, 0, false)),
    ...as(Surface.roof, limb([[0, 13.6, 0, 1.72], [0, 14.6, -0.06, 1.38], [0.08, 15.7, -0.1, 1.02], [0.45, 16.75, -0.05, 0.74], [1.2, 17.45, 0.12, 0.5], [2.1, 17.55, 0.3, 0.32], [2.75, 17.2, 0.4, 0.2]], roof, 9)),
    prism(1.64, 1.76, 0.5, 12, BRASS.mid, 0, 13.75, 0),
  ];
}

/** Where the bell hangs from the hat's tip. */
const BELL = [2.78, 16.93 + UP, 0.4] as const;
const bell = (): BufferGeometry[] => [
  facet(new TorusGeometry(0.17, 0.06, 4, 6), BRASS.lo),
  lathe([[0.86, -1.4], [0.8, -1.23], [0.58, -0.93], [0.5, -0.43], [0.34, -0.18], [0, -0.1]], 10, BRASS.hi, 0, 0, 0, false),
  lathe([[0, -1.28], [0.84, -1.38]], 10, BRASS.lo, 0, 0, 0, false), lathe([[0.88, -1.4], [0.9, -1.28], [0.82, -1.18]], 10, BRASS.mid, 0, 0, 0, false),
];
const clapper = (): BufferGeometry[] => [prism(0.05, 0.05, 1.2, 4, BRASS.lo, 0, -1.6), facet(new TorusGeometry(0.1, 0.09, 4, 6), INK, 0, -1.6, 0)];

/** The key in his back that winds him, facing +z: its plate stays, the key turns. */
const KEY = { y: 5.6, z: 2.36 } as const;
const key = (): BufferGeometry[] => [
  without(prism(0.17, 0.2, 0.95, 6, BRASS.lo), 0, -1, 0).rotateX(Math.PI / 2),
  block(0.5, 0.42, 0.3, BRASS.mid, 0, 0, 0.95),
  ...[-1, 1].map((s) => facet(new TorusGeometry(0.46, 0.17, 4, 8), BRASS.hi, s * 0.72, 0, 0.95)),
];

/** What shows from behind: the plate of the key, the folds of his cloak, his long hair in a clasp. */
function back(): BufferGeometry[] {
  const out: BufferGeometry[] = [];
  const turned = (g: BufferGeometry): BufferGeometry => g.rotateY(Math.PI);
  out.push(turned(prism(0.72, 0.86, 0.3, 8, BRASS.mid).rotateX(Math.PI / 2).translate(0, KEY.y, KEY.z - 0.3)));
  for (const a of [0.42, 0.95]) for (const s of [-1, 1]) {
    const at = (y: number, r: number, w: number) => [Math.sin(a * s) * (radius(y) + r), y, -Math.cos(a * s) * (radius(y) + r), w] as const;
    out.push(...as(Surface.rock, limb([at(1.35, -0.1, 0.42), at(4.6, -0.12, 0.34), at(8.2, -0.1, 0.26), at(10.9, -0.2, 0.08)], (_, n) => (n.y > 0.02 ? STONE.hi : STONE.lo), 5)));
  }
  return out;
}

export const timekeeper: LandmarkBuilder = (p) => {
  const base = as(Surface.rock, without(prism(3.15, 3.35, 0.38, 12, p.trimShade), 0, -1, 0), without(prism(2.95, 3.05, 0.34, 12, p.trim, 0, 0.36), 0, -1, 0));
  const low = join([...base, ...cloak(), ...back()]);
  bakeAo(low, 0, 3, 0.2);
  const high = join([...arms(), ...head(), ...hat(), ...dial()].map(lift));
  const glow = [-1, 1].map((s) => lift(plaque(0.27, 0.1, 10, LIT, s * 0.62, 12.62, 1.2)));
  return { parts: [low, high], glow, height: 19.9, radius: 3.2, reach: 3.4, flag: null } satisfies Landmark;
};

/** The box that keeps a kid out of the works, in the wizard's own space: middle and size. */
export const WORKS_GUARD = { at: [0, 3.2, 2.05], size: [2.9, 5, 0.9] } as const;

/** His moving parts: hour and minute hand, three wheels, pendulum, bell, clapper, key, setting wheel and its pinion. */
export function timekeeperParts(): Part[] {
  const at = (x: number, y: number, z: number): Matrix4 => new Matrix4().makeTranslation(x, y, z);
  const onFace = (z: number): Matrix4 => at(0, DIAL.y + UP, DIAL.z).multiply(new Matrix4().makeRotationX(DIAL.lean)).multiply(at(0, 0, z));
  const { r } = DIAL;
  return [
    { geometry: join([hand(r * 0.56, 0.17)]), rest: onFace(0.28) },
    { geometry: join([hand(r * 0.84, 0.12), plaque(0.16, 0.14, 8, BRASS.hi, 0, 0, 0.07)]), rest: onFace(0.37) },
    ...WHEELS.map(([teeth, colour, x, y]) => ({ geometry: join(gear(teeth, colour)), rest: at(x, y, 1.3) })),
    { geometry: join(pendulum()), rest: at(0, 6.45, 1.75) },
    { geometry: join(bell()), rest: at(...BELL) },
    { geometry: join(clapper()), rest: at(...BELL) },
    { geometry: join(key()), rest: at(0, KEY.y, -KEY.z).multiply(new Matrix4().makeRotationY(Math.PI)) },
    { geometry: join([...gear(SET.teeth, BRASS.hi, 0.2), axle(0.6)]), rest: settingAt() },
    { geometry: join([...gear(SET.pinion, 0xc98a4a, 0.2), axle(0.6)]), rest: settingAt().multiply(new Matrix4().makeTranslation(PINION.x, PINION.y, 0)) },
  ];
}

/** Seconds the pendulum takes from side to side, and its swing (rad). */
const BEAT = 1.6;
const SWING = 0.11;

/** The pendulum lets the great wheel go on by half a tooth each beat; the wheels, the key and the hands follow from it. */
export function timekeeperDrive(): Drive {
  let midnight = 0;
  let checked = -Infinity;
  return (rig, t, _, works) => {
    if (t - checked > 60) {
      checked = t;
      midnight = Date.now() - dayTime(new Date());
    }
    const { hour, minute } = handsAt(Date.now() - midnight);
    rig.turn(0, 'Z', -hour);
    rig.turn(1, 'Z', -minute);
    const beat = t / BEAT;
    const k = Math.min(1, (beat % 1) / 0.2);
    const beats = Math.floor(beat) + k * k * (3 - 2 * k);
    // Whole turns are left out, so the angles stay small.
    const great = -((beats % (24 * 56)) * Math.PI) / WHEELS[0][0] - works.jam.k * 0.07;
    for (let i = 0; i < 3; i++) rig.turn(2 + i, 'Z', meshed(i, great));
    rig.turn(5, 'Z', SWING * Math.cos(Math.PI * beat));
    rig.turn(6, 'Z', works.swing());
    rig.turn(7, 'Z', works.swing(0.22) * 1.2);
    rig.turn(8, 'Z', great / 4);
    const set = great - works.jam.turned;
    rig.turn(9, 'Z', set);
    rig.turn(10, 'Z', SET.up + Math.PI - Math.PI / SET.pinion + ((SET.up - set) * SET.teeth) / SET.pinion);
  };
}

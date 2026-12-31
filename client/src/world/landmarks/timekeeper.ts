import { Color, TorusGeometry, Vector3, type BufferGeometry } from 'three';
import { block, join, limb, loft, painted, skin, tag, type Paint } from '../loft';
import { PropColour } from '../props/prop-shapes';
import { Surface, type SurfaceId } from '../surfaces';
import type { Landmark, LandmarkBuilder } from './landmarks';
import { bakeAo, disc, facet, lathe, prism } from './shapes';

/** ROUGH: the clock tower as the Timekeeper, a stone wizard: cloak = tower, works in its opening, clock in his hands, hat = roof, bell on the hat's tip. */

type P3 = readonly [number, number, number];
const BRASS = { hi: 0xf0b843, mid: 0xd9a441, lo: 0xa8742c } as const;
const STONE = { hi: 0xf8efdc, lo: 0xe6d6b8, skin: 0xf3dcc0, beard: 0xfffaf0 } as const;
const TEAL = { hi: 0x2fa39a, lo: 0x1f7a78 } as const;
const DARK = 0x2c3350;
const INK = 0x2b2f3a;
const as = (s: SurfaceId, ...g: BufferGeometry[]): BufferGeometry[] => g.map((x) => tag(x, s));

/** A toothed wheel facing +z, `r` to the tooth tips, with `spokes` round holes' worth of arms over a dark hub. */
export function gear(r: number, teeth: number, d: number, colour: number, x: number, y: number, z: number, turn = 0): BufferGeometry[] {
  const n = teeth * 4;
  const ring = (k: number, zz: number): Vector3[] => Array.from({ length: n }, (_, i) => {
    const a = ((i + 0.5) / n) * Math.PI * 2 + turn;
    const q = (i % 4 < 2 ? r : r * 0.82) * k;
    return new Vector3(x + Math.cos(a) * q, y + Math.sin(a) * q, zz);
  });
  const rim = skin([ring(1, z - d / 2), ring(1, z + d / 2)], (_, m) => (m.z > 0.5 ? colour : BRASS.lo), 'last');
  const out = [rim, disc(r * 0.6, d, 12, BRASS.lo, x, y, z + 0.03), disc(r * 0.2, d * 1.8, 8, BRASS.hi, x, y, z)];
  for (let k = 0; k < 3; k++) out.push(facetBar(r * 1.24, r * 0.16, d, colour, x, y, z + 0.06, turn + (k * Math.PI) / 3));
  return out;
}

/** A flat bar `len` long through (x, y) turned by `a`, facing +z. */
function facetBar(len: number, w: number, d: number, colour: number, x: number, y: number, z: number, a: number): BufferGeometry {
  return block(len, w, d, colour, 0, 0, 0).rotateZ(a).translate(x, y, z);
}

/** The cloak's radius at height `y`. */
const CLOAK: readonly (readonly [number, number])[] = [[0.7, 2.9], [1.5, 2.78], [3.6, 2.5], [6, 2.25], [8.5, 2.1], [10.1, 2.1], [11.7, 2.15], [12.8, 1.85], [13.5, 1.15]];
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
  const radius = (y: number): number => {
    const k = Math.max(1, CLOAK.findIndex(([h]) => h >= y));
    const [[y0, r0], [y1, r1]] = [CLOAK[k - 1]!, CLOAK[k]!];
    return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
  };
  // Courses of cut stone, open in front as far as the arch.
  const ring = (y: number, grow: number): Vector3[] => {
    const r = radius(y) + grow;
    const a = Math.asin(Math.min(1, Math.max(0.001, gap(y)) / r));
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

/** The works: three wheels in mesh and the pendulum that swings under them. */
function works(): BufferGeometry[] {
  const out = [
    ...gear(1.0, 12, 0.24, BRASS.mid, 0.05, 6.45, 1.35, 0.1),
    ...gear(0.62, 8, 0.24, BRASS.hi, -0.86, 5.05, 1.2, 0.35),
    ...gear(0.5, 7, 0.24, 0xc98a4a, 0.92, 5.2, 1.2, 0.2),
  ];
  // The pendulum, caught a little off the middle.
  const swing = 0.09;
  const bob = [
    block(0.13, 4.5, 0.1, BRASS.hi, 0, -2.25, 0), disc(0.72, 0.22, 16, BRASS.mid, 0, -4.4, 0.02), disc(0.52, 0.3, 16, BRASS.hi, 0, -4.4, 0.02),
    disc(0.2, 0.38, 8, TEAL.hi, 0, -4.4, 0.02),
  ];
  for (const g of bob) out.push(g.rotateZ(swing).translate(0.05, 6.45, 1.75));
  return out;
}

/** The clock at (h, m), as a great pocket watch in both hands. */
function clock(h: number, m: number): BufferGeometry[] {
  const { r } = DIAL;
  const out = [disc(r + 0.28, 0.5, 20, BRASS.mid, 0, 0, -0.1), disc(r + 0.08, 0.56, 20, TEAL.hi, 0, 0, -0.08), disc(r - 0.1, 0.62, 20, 0xfffdf5, 0, 0, -0.06)];
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    const big = k % 3 === 0;
    out.push(block(big ? 0.2 : 0.11, big ? 0.42 : 0.24, 0.05, big ? INK : TEAL.lo, 0, r - (big ? 0.4 : 0.32), 0.27).rotateZ(-a));
  }
  const hand = (len: number, w: number, z: number, turn: number): BufferGeometry => skin([0, 0.07].map((dz) => [[-w * 0.6, -0.28], [w * 0.6, -0.28], [w, len * 0.55], [0, len], [-w, len * 0.55]].map(([x, y]) => new Vector3(x, y, z + dz))), INK).rotateZ(-turn);
  out.push(hand(r * 0.56, 0.17, 0.28, ((h % 12) / 12 + m / 720) * Math.PI * 2), hand(r * 0.84, 0.12, 0.37, (m / 60) * Math.PI * 2), disc(0.16, 0.2, 8, BRASS.hi, 0, 0, 0.4));
  return out.map(onDial);
}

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
  out.push(...as(Surface.rock, loft([{ z: -1.5, y: 12.1, w: 0.95, h: 1.2 }, { z: -1.0, y: 12.2, w: 1.35, h: 1.3 }, { z: 0.1, y: 12.35, w: 1.5, h: 1.15 }], STONE.beard), limb([[0, 12, -1.35, 1.1, 0.5], [0, 11, -1.75, 1.0, 0.5], [0, 10, -2.2, 0.3, 0.5]], STONE.beard, 6)));
  // The beard in three locks, parted round the clock's top.
  for (const [x, y, w] of [[0, 9.9, 0.75], [-0.85, 10.2, 0.6], [0.85, 10.2, 0.6]] as const) out.push(...as(Surface.rock, limb([[x * 0.75, 11.95, 1.1, w * 0.8, 0.7], [x * 1.15, 11.1, 1.65, w, 0.7], [x * 1.4, y, 1.95, w * 0.35, 0.7]], (_, n) => (n.y > -0.2 ? STONE.beard : 0xe4dccb), 6)));
  for (const s of [-1, 1]) {
    out.push(limb([[s * 0.1, 11.92, 1.75, 0.3], [s * 0.85, 11.75, 1.7, 0.3], [s * 1.5, 11.95, 1.3, 0.2], [s * 1.75, 12.25, 1.1, 0.03]], STONE.beard, 6));
    out.push(block(0.95, 0.3, 0.5, STONE.beard, 0, 0, 0).rotateZ(-s * 0.14).translate(s * 0.72, 12.97, 1.32));
    out.push(block(0.62, 0.2, 0.18, 0xdcb48f, s * 0.62, 12.8, 1.21), disc(0.17, 0.2, 8, INK, s * 0.58, 12.56, 1.2));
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

/** The bell on the hat's tip. */
export const BELL = { x: 2.78, y: 16.95, z: 0.4 } as const;
function bell(): BufferGeometry[] {
  const { x, y, z } = BELL;
  return [
    facet(new TorusGeometry(0.17, 0.06, 4, 8), BRASS.lo, x, y - 0.02, z),
    lathe([[0.86, -1.42], [0.8, -1.25], [0.58, -0.95], [0.5, -0.45], [0.34, -0.2], [0, -0.12]], 10, BRASS.hi, x, y, z, false),
    lathe([[0, -1.3], [0.84, -1.4]], 10, BRASS.lo, x, y, z, false), lathe([[0.88, -1.42], [0.9, -1.3], [0.82, -1.2]], 10, BRASS.mid, x, y, z, false),
    prism(0.05, 0.05, 0.6, 5, BRASS.lo, x, y - 1.6, z), facet(new TorusGeometry(0.1, 0.09, 4, 6), INK, x, y - 1.62, z),
  ];
}

export const timekeeper: LandmarkBuilder = (p) => {
  const now = new Date();
  const base = as(Surface.rock, prism(3.15, 3.35, 0.38, 12, p.trimShade), prism(2.95, 3.05, 0.34, 12, p.trim, 0, 0.36));
  const low = join([...base, ...cloak()]);
  const high = join([...arms(), ...head(), ...hat()].map(lift));
  bakeAo(low, 0, 3, 0.2);
  const parts = [low, high, join(works()), join([...clock(now.getHours(), now.getMinutes()), ...bell()].map(lift))];
  const glow = [-1, 1].map((s) => lift(disc(0.27, 0.1, 10, PropColour.lamp, s * 0.62, 12.62, 1.2)));
  const lm: Landmark = { parts, glow, height: 19.9, radius: 3.2, reach: 3.4, flag: null };
  return lm;
};

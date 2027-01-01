import { Color, IcosahedronGeometry, Matrix4, OctahedronGeometry, Quaternion, Vector3, type BufferGeometry } from 'three';
import type { Kid, Part } from '../clockwork';
import { facet, lathe, plaque } from '../landmarks/shapes';
import { block, join, loft, painted, skin, tag } from '../loft';
import { Surface } from '../surfaces';
import { BRASS, limb } from './bits';

/** Who works in the shops, feet (or seat) at y 0, facing +z. Each wears the trade on the head: a pincushion, a folded paper boat. */

export const YELLOW = 0xf6c445;
export const RED = 0xe5484d;
export const CREAM = 0xfff4e0;
export const STEEL = 0xd5dbe6;
export const INK = 0x2b2f3a;
export const PURPLE = 0x8e5ad8;

export type P3 = readonly [number, number, number];

/** A worker in pieces: what keeps still, the head on its neck, and what works at its joint. */
export interface Worker {
  readonly body: readonly BufferGeometry[];
  readonly head: readonly BufferGeometry[];
  readonly neck: P3;
  readonly arms: readonly BufferGeometry[];
  readonly joint: P3;
}

/** A worker's body, head and arms as clockwork parts, the worker standing at `at`. */
export function workerParts(w: Worker, at: Matrix4): Part[] {
  return ([[w.body, [0, 0, 0]], [w.head, w.neck], [w.arms, w.joint]] as const).map(([g, [x, y, z]]) => ({
    geometry: join(g).translate(-x, -y, -z), rest: at.clone().multiply(new Matrix4().makeTranslation(x, y, z)),
  }));
}

/** How near (m) a kid is noticed, and how far away forgotten; how long (s) the first look lasts, a later glance, and the work between. */
const NOTICE = { near: 6, far: 7.5, first: 3.2, glance: 1.5, work: 9 } as const;

/** Looking up from the work when a kid comes, and now and then while it stays. */
export class Watch {
  /** How far up from the work the eyes are (0..1), and where the kid is (rad off straight ahead). */
  look = 0;
  yaw = 0;
  private here = false;
  private left = 0;

  /** `x`, `z`, `turn`: where the head is and which way the worker faces. */
  step(kid: Kid, x: number, z: number, turn: number, dt: number): void {
    const [dx, dz] = [kid.x - x, kid.z - z];
    const d = kid.near ? Math.hypot(dx, dz) : Infinity;
    const off = Math.atan2(dx, dz) - turn;
    const a = Math.atan2(Math.sin(off), Math.cos(off));
    if (d > NOTICE.far) this.here = false;
    else if (d < NOTICE.near && !this.here) (this.here = true), (this.left = NOTICE.first);
    this.left -= dt;
    if (this.left < -NOTICE.work) this.left = NOTICE.glance;
    const up = this.here && this.left > 0 && Math.abs(a) < 1.9 ? 1 : 0;
    this.look += (up - this.look) * Math.min(1, dt * 5);
    if (up) this.yaw += (Math.max(-1.15, Math.min(1.15, a)) - this.yaw) * Math.min(1, dt * 7);
  }
}

/** Eased 0..1. */
export const ease = (k: number): number => {
  const q = Math.max(0, Math.min(1, k));
  return q * q * (3 - 2 * q);
};

export const cloth = (g: BufferGeometry): BufferGeometry => tag(g, Surface.cloth);
/** A cut-cornered box: centre x, foot y, centre z. */
export const slab = (w: number, h: number, d: number, colour: number, x: number, y: number, z: number, taper = 1): BufferGeometry => block(w, h, d, colour, x, y + h / 2, z, taper);
/** An upright body through [height, half width, half depth, z] cuts. */
export const upright = (cuts: readonly (readonly [number, number, number, number?])[], paint: Parameters<typeof loft>[1], c = 0.3): BufferGeometry =>
  skin(cuts.map(([y, w, d, z = 0]) => [[w, -d * (1 - c)], [w, d * (1 - c)], [w * (1 - c), d], [-w * (1 - c), d], [-w, d * (1 - c)], [-w, -d * (1 - c)], [-w * (1 - c), -d], [w * (1 - c), -d]].map(([a, b]) => new Vector3(a, y, z + b!))), paint);

/** A flat mark painted on something, facing +z. */
export const mark = (w: number, h: number, colour: number, x: number, y: number, z: number, turn = 0): BufferGeometry => {
  const q = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([a, b]) => [a! * Math.cos(turn) - b! * Math.sin(turn) + x, a! * Math.sin(turn) + b! * Math.cos(turn) + y, z]);
  const c = new Color(colour);
  return painted([0, 1, 2, 0, 2, 3].flatMap((i) => q[i]!), Array.from({ length: 6 }, () => [c.r, c.g, c.b]).flat());
};

/** Eyes, brows and a smile on a face at depth `z`, the eyes' middle at height `y`. */
export function face(y: number, z: number, wide: number, brow: number, smile: number): BufferGeometry[] {
  const out: BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    out.push(plaque(0.085, 0.02, 8, INK, 0, 0, 0).scale(0.85, 1.2, 1).translate(s * wide, y, z), mark(0.05, 0.05, 0xffffff, s * wide + 0.025, y + 0.045, z + 0.016));
    out.push(slab(0.2, 0.055, 0.05, brow, 0, 0, 0).rotateZ(-s * 0.12).translate(s * wide, y + 0.15, z));
    out.push(mark(0.1, 0.045, 0x7a2f2f, s * (smile / 2 + 0.03), y - 0.25, z + 0.012, s * 0.6));
  }
  out.push(mark(smile, 0.045, 0x7a2f2f, 0, y - 0.28, z + 0.012));
  return out;
}

/** The tailors' hat: a pincushion like a tomato, `r` wide, with a leaf star and five pins in it. */
export function pincushion(r: number, y: number): BufferGeometry[] {
  const out: BufferGeometry[] = [];
  const n = 10;
  const ball = lathe([[r * 0.62, 0], [r, r * 0.34], [r * 0.94, r * 0.72], [r * 0.5, r * 0.98], [0, r * 0.9]], n, RED, 0, y, 0, false);
  out.push(cloth(ball));
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + 0.3;
    out.push(limb([[0, y + r * 0.93, 0, 0.09], [Math.sin(a) * r * 0.55, y + r * 1.0, Math.cos(a) * r * 0.55, 0.02]], 0x4f9d57, 4));
  }
  const pins: readonly (readonly [number, number, number])[] = [[0.5, 0.75, YELLOW], [-0.55, 0.9, 0x7dbdeb], [-1.3, 0.55, CREAM], [1.35, 0.6, 0x7dbdeb], [2.8, 0.6, YELLOW]];
  for (const [a, up, colour] of pins) {
    const d = new Vector3(Math.sin(a) * Math.cos(up), Math.sin(up), Math.cos(a) * Math.cos(up));
    const at = (k: number): P3 => [d.x * r * k, y + r * 0.42 + d.y * r * k, d.z * r * k];
    out.push(limb([[...at(0.7), 0.024], [...at(1.5), 0.024]], STEEL, 3), facet(new OctahedronGeometry(r * 0.17), colour, ...at(1.55)));
  }
  return out;
}

/** The boatbuilders' hat: a boat folded from paper, `k` its size, pointing left and right. */
export function paperBoat(k: number, y: number, z = 0): BufferGeometry[] {
  const paper = (_: Vector3, n: Vector3): number => (n.y > 0.5 ? 0xdfe9f7 : n.x > 0.35 ? 0xcfdcf0 : 0xffffff);
  const ring = (w: number, d: number, h: number, up: number): Vector3[] => [[w, 0, h + up], [0, d, h], [-w, 0, h + up], [0, -d, h]].map(([a, b, c]) => new Vector3(a! * k, y + c! * k, z + b! * k));
  return [
    skin([ring(0.5, 0.5, 0, 0), ring(0.98, 0.56, 0.26, 0.2)], paper),
    skin([ring(0.46, 0.34, 0.2, 0), ring(0.03, 0.03, 0.86, 0)], paper),
  ];
}

/** A tape measure round the neck, its two ends down the front to `end`. */
export function tape(half: number, y: number, z: number, end: number): BufferGeometry[] {
  const out: BufferGeometry[] = [cloth(slab(half * 2 + 0.16, 0.09, 0.42, YELLOW, 0, y - 0.02, 0))];
  for (const s of [-1, 1]) {
    const foot = end + (s > 0 ? 0.18 : 0);
    out.push(cloth(slab(0.13, y - foot, 0.05, YELLOW, s * half, foot, z)));
    for (let t = foot + 0.12; t < y - 0.1; t += 0.17) out.push(mark(0.07, 0.028, INK, s * half + 0.03, t, z + 0.03));
  }
  return out;
}

export const hand = (p: P3, r: number, colour: number): BufferGeometry => slab(r * 2, r * 2, r * 2, colour, p[0], p[1] - r, p[2]);

/** Where the tailor's apprentice holds the needle: its eye, and its tip, off the elbow's forearm; the stitch it goes into; the hand's lowest place. */
const SEW = { elbow: [0.78, 0.72, 0.1], up: [0.86, 1.5, 0.52], down: [0.2, 0.58, 0.75], eye: [0.05, -0.07, 0.1] } as const;
export const STITCH: P3 = [0.12, 0.42, 0.62];
/** The needle's eye off the elbow, and the turn that brings the hand down to the cloth. */
export const NEEDLE_EYE = new Vector3(...SEW.up).sub(new Vector3(...SEW.elbow)).add(new Vector3(...SEW.eye));
export const SEW_DOWN = new Quaternion().setFromUnitVectors(new Vector3(...SEW.up).sub(new Vector3(...SEW.elbow)).normalize(), new Vector3(...SEW.down).sub(new Vector3(...SEW.elbow)).normalize());

/** The tailor's apprentice: a small one cross-legged as tailors sit, two puffs of hair under a pincushion a size too big, a jacket on the knees; one arm sews. */
export function apprenticeTailor(): Worker {
  const skinTone = 0x8f5d3f;
  const hair = 0x2a2030;
  const green = 0x57b894;
  const body: BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    body.push(cloth(limb([[s * 0.2, 0.2, -0.1, 0.19], [s * 0.74, 0.22, 0.3, 0.17], [-s * 0.12, 0.13, 0.58, 0.13]], 0x3f7fb8, 5)));
    body.push(slab(0.34, 0.2, 0.24, CREAM, -s * 0.24, 0.02, 0.6));
  }
  body.push(cloth(upright([[0.05, 0.36, 0.27], [0.85, 0.36, 0.26], [0.98, 0.2, 0.18]], green)));
  // The jacket on the knees: yellow, one sleeve hanging down, a red button going on.
  body.push(cloth(skin([[[-0.6, 0.42, 0.12], [0.6, 0.42, 0.12], [0.66, 0.3, 0.7], [-0.66, 0.3, 0.7]], [[-0.55, 0.5, 0.14], [0.55, 0.5, 0.14], [0.6, 0.38, 0.72], [-0.6, 0.38, 0.72]]].map((r) => r.map(([x, y, z]) => new Vector3(x, y, z))), YELLOW)));
  body.push(cloth(slab(0.95, 0.52, 0.09, YELLOW, 0, -0.16, 0.76)), cloth(slab(0.28, 0.62, 0.12, 0xe0a92f, -0.62, -0.22, 0.72)), plaque(0.1, 0.05, 8, RED, 0.12, 0.12, 0.81), plaque(0.1, 0.05, 8, RED, 0.12, -0.06, 0.81));
  body.push(cloth(limb([[-0.36, 0.84, 0, 0.13], [-0.58, 0.5, 0.2, 0.11]], green, 5)), limb([[-0.58, 0.5, 0.2, 0.09], [-0.2, 0.5, 0.52, 0.08]], skinTone, 6), hand([-0.16, 0.5, 0.54], 0.1, skinTone));
  const { elbow, up, eye } = SEW;
  body.push(cloth(limb([[0.36, 0.84, 0, 0.13], [...elbow, 0.12]], green, 5)));
  body.push(...tape(0.17, 0.95, 0.29, 0.55));
  const arms = [
    facet(new IcosahedronGeometry(0.12, 0), green, ...elbow), limb([[...elbow, 0.09], [up[0], up[1] - 0.06, up[2], 0.08]], skinTone, 6), hand(up, 0.1, skinTone),
    limb([[up[0] + eye[0], up[1] + eye[1], up[2] + eye[2], 0.035], [up[0] - 0.26, up[1] + 0.2, up[2] + eye[2] + 0.36, 0.008]], STEEL, 5),
  ];
  const z = 0.37;
  const head = [upright([[0.98, 0.34, 0.33], [1.1, 0.4, 0.37], [1.7, 0.4, 0.37]], skinTone, 0.18), slab(0.86, 0.46, 0.5, hair, 0, 1.28, -0.2), ...face(1.36, z, 0.18, hair, 0.16)];
  for (const s of [-1, 1]) head.push(facet(new IcosahedronGeometry(0.29, 1), hair, s * 0.55, 1.5, -0.12), slab(0.12, 0.1, 0.16, PURPLE, s * 0.39, 1.46, -0.12));
  head.push(...pincushion(0.45, 1.66));
  return { body, head, neck: [0, 1, 0], arms, joint: elbow };
}

/** The boatbuilder's apprentice: a thin kid in blue dungarees and boots, ginger hair on end round a paper boat, both hands on a brush as long as an oar whose tip is at `tip`. */
export function apprenticeBuilder(tip: P3): Worker {
  const skinTone = 0xf3cba6;
  const hair = 0xd9682b;
  const denim = 0x3b6fb5;
  const body: BufferGeometry[] = [];
  for (const s of [-1, 1]) body.push(slab(0.3, 0.42, 0.4, YELLOW, s * 0.2, 0, 0.03), cloth(slab(0.27, 0.62, 0.3, denim, s * 0.19, 0.4, 0)));
  body.push(cloth(upright([[0.95, 0.35, 0.24], [1.35, 0.34, 0.24], [1.8, 0.36, 0.24], [1.9, 0.2, 0.17]], (p) => (p.y > 1.38 ? CREAM : denim))));
  body.push(cloth(slab(0.46, 0.38, 0.05, denim, 0, 1.32, 0.25)), plaque(0.05, 0.03, 6, BRASS, -0.17, 1.62, 0.27), plaque(0.05, 0.03, 6, BRASS, 0.17, 1.62, 0.27));
  for (const s of [-1, 1]) body.push(cloth(slab(0.1, 0.26, 0.54, denim, s * 0.2, 1.64, 0)));
  for (const [x, y, r] of [[-0.1, 1.46, 0.06], [0.2, 0.85, 0.07], [0.1, 1.12, 0.045]] as const) body.push(plaque(r, 0.03, 6, RED, x, y, x === 0.2 ? 0.14 : 0.26));
  // Both hands on the brush, from behind the hip to its tip.
  const butt = new Vector3(0.42, 1.15, -0.35);
  const end = new Vector3(...tip);
  const at = (k: number): P3 => { const q = butt.clone().lerp(end, k); return [q.x, q.y, q.z]; };
  const [low, high] = [at(0.3), at(0.56)];
  const arms = [tag(limb([[...at(0), 0.045], [...at(0.86), 0.045]], 0xe0b07a, 5), Surface.wood), limb([[...at(0.82), 0.075], [...at(0.89), 0.09]], STEEL, 6), limb([[...at(0.88), 0.1, 0.6], [...at(1), 0.05, 0.6]], RED, 6)];
  for (const [s, h] of [[1, low], [-1, high]] as const) {
    const e: P3 = [s * 0.64, 1.34, (h[2] + 0.1) * 0.4 - 0.05];
    arms.push(cloth(limb([[s * 0.38, 1.74, 0, 0.14], [(s * 0.38 + e[0]) / 2, 1.56, e[2] / 2, 0.13]], CREAM, 6)), limb([[(s * 0.38 + e[0]) / 2, 1.56, e[2] / 2, 0.09], [...e, 0.09], [...h, 0.08]], skinTone, 6), hand(h, 0.1, skinTone));
  }
  const z = 0.37;
  const head = [upright([[1.88, 0.33, 0.33], [2.0, 0.39, 0.37], [2.6, 0.39, 0.37]], skinTone, 0.18), slab(0.84, 0.36, 0.5, hair, 0, 2.28, -0.18), ...face(2.26, z, 0.17, hair, 0.2)];
  for (let k = 0; k < 7; k++) {
    const a = Math.PI * (1 + k / 6);
    head.push(limb([[Math.sin(a) * 0.32, 2.5, Math.cos(a) * 0.3, 0.14], [Math.sin(a) * 0.62, 2.62 + (k % 2) * 0.1, Math.cos(a) * 0.56, 0.02]], hair, 4));
  }
  for (const s of [-1, 1]) for (const [dx, dy] of [[0.24, -0.12], [0.31, -0.17], [0.19, -0.18]] as const) head.push(mark(0.035, 0.035, 0xc98a5e, s * dx, 2.26 + dy, z + 0.008));
  head.push(slab(0.14, 0.05, 0.03, RED, 0.24, 2.05, z), ...paperBoat(0.78, 2.56, -0.02));
  return { body, head, neck: [0, 1.9, 0], arms, joint: [0, 1.62, 0] };
}

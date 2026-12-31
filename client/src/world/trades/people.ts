import { Color, IcosahedronGeometry, OctahedronGeometry, Vector3, type BufferGeometry } from 'three';
import { facet, lathe, plaque } from '../landmarks/shapes';
import { block, loft, painted, skin, tag } from '../loft';
import { Surface } from '../surfaces';
import { limb } from './tube';

/** The four who work in the shops, feet (or seat) at y 0, facing +z. Each wears the trade on the head: a pincushion, a folded paper boat. */

export const YELLOW = 0xf6c445;
export const RED = 0xe5484d;
export const CREAM = 0xfff4e0;
export const WOOD = 0xb97a4a;
export const STEEL = 0xd5dbe6;
export const NAVY = 0x24477a;
const INK = 0x2b2f3a;
const PURPLE = 0x8e5ad8;
const PLUM = 0x4d3391;
const BRASS = 0xf0b843;

type P3 = readonly [number, number, number];
const cloth = (g: BufferGeometry): BufferGeometry => tag(g, Surface.cloth);
/** A cut-cornered box: centre x, foot y, centre z. */
const slab = (w: number, h: number, d: number, colour: number, x: number, y: number, z: number, taper = 1): BufferGeometry => block(w, h, d, colour, x, y + h / 2, z, taper);
/** An upright body through [height, half width, half depth, z] cuts. */
const upright = (cuts: readonly (readonly [number, number, number, number?])[], paint: Parameters<typeof loft>[1], c = 0.3): BufferGeometry =>
  skin(cuts.map(([y, w, d, z = 0]) => [[w, -d * (1 - c)], [w, d * (1 - c)], [w * (1 - c), d], [-w * (1 - c), d], [-w, d * (1 - c)], [-w, -d * (1 - c)], [-w * (1 - c), -d], [w * (1 - c), -d]].map(([a, b]) => new Vector3(a, y, z + b!))), paint);

/** A flat mark painted on something, facing +z. */
export const mark = (w: number, h: number, colour: number, x: number, y: number, z: number, turn = 0): BufferGeometry => {
  const q = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([a, b]) => [a! * Math.cos(turn) - b! * Math.sin(turn) + x, a! * Math.sin(turn) + b! * Math.cos(turn) + y, z]);
  const c = new Color(colour);
  return painted([0, 1, 2, 0, 2, 3].flatMap((i) => q[i]!), Array.from({ length: 6 }, () => [c.r, c.g, c.b]).flat());
};

/** Parts turned `yaw` and nodded `nod` about (0, y, 0): a head on its neck. */
function turned(parts: BufferGeometry[], y: number, yaw: number, nod: number, tilt = 0): BufferGeometry[] {
  return parts.map((g) => g.translate(0, -y, 0).rotateZ(tilt).rotateX(nod).rotateY(yaw).translate(0, y, 0));
}

/** Eyes, brows and a smile on a face at depth `z`, the eyes' middle at height `y`. */
function face(y: number, z: number, wide: number, brow: number, smile: number): BufferGeometry[] {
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
function pincushion(r: number, y: number): BufferGeometry[] {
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
function paperBoat(k: number, y: number, z = 0): BufferGeometry[] {
  const paper = (_: Vector3, n: Vector3): number => (n.y > 0.5 ? 0xdfe9f7 : n.x > 0.35 ? 0xcfdcf0 : 0xffffff);
  const ring = (w: number, d: number, h: number, up: number): Vector3[] => [[w, 0, h + up], [0, d, h], [-w, 0, h + up], [0, -d, h]].map(([a, b, c]) => new Vector3(a! * k, y + c! * k, z + b! * k));
  return [
    skin([ring(0.5, 0.5, 0, 0), ring(0.98, 0.56, 0.26, 0.2)], paper),
    skin([ring(0.46, 0.34, 0.2, 0), ring(0.03, 0.03, 0.86, 0)], paper),
  ];
}

/** A tape measure round the neck, its two ends down the front to `end`. */
function tape(half: number, y: number, z: number, end: number): BufferGeometry[] {
  const out: BufferGeometry[] = [cloth(slab(half * 2 + 0.16, 0.09, 0.42, YELLOW, 0, y - 0.02, 0))];
  for (const s of [-1, 1]) {
    const foot = end + (s > 0 ? 0.18 : 0);
    out.push(cloth(slab(0.13, y - foot, 0.05, YELLOW, s * half, foot, z)));
    for (let t = foot + 0.12; t < y - 0.1; t += 0.17) out.push(mark(0.07, 0.028, INK, s * half + 0.03, t, z + 0.03));
  }
  return out;
}

const hand = (p: P3, r: number, colour: number): BufferGeometry => slab(r * 2, r * 2, r * 2, colour, p[0], p[1] - r, p[2]);

/** The master tailor: thin as a needle and twice a kid's height, round glasses, a curled moustache, sleeves rolled into armbands; both hands lead the cloth at `hands`. */
export function masterTailor(hands: readonly [P3, P3], look: readonly [number, number]): BufferGeometry[] {
  const skinTone = 0xf0c39a;
  const hair = 0x8d93a8;
  const out: BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    out.push(cloth(limb([[s * 0.17, 1.8, 0, 0.17], [s * 0.2, 0.12, 0, 0.12]], 0x3a3560, 5)));
    out.push(limb([[s * 0.2, 0.09, -0.14, 0.12], [s * 0.24, 0.08, 0.55, 0.04]], INK, 4));
  }
  // A long waistcoat over a cream shirt.
  out.push(cloth(upright([[1.55, 0.38, 0.27], [1.95, 0.3, 0.22], [2.75, 0.42, 0.26], [2.98, 0.24, 0.18]], (p, n) => (n.z > 0.6 && Math.abs(p.x) < 0.08 && p.y > 2.2 ? CREAM : PURPLE))));
  for (let k = 0; k < 3; k++) out.push(plaque(0.045, 0.04, 6, BRASS, 0, 1.85 + k * 0.27, 0.26));
  for (const s of [-1, 1] as const) {
    const h = hands[s < 0 ? 0 : 1];
    const elbow: P3 = [s * 0.86, 2.12, 0.16];
    out.push(cloth(limb([[s * 0.36, 2.78, 0, 0.15], [...elbow, 0.13], [h[0], h[1] + 0.12, h[2] - 0.08, 0.1]], CREAM, 5)));
    out.push(cloth(limb([[s * 0.66, 2.38, 0.1, 0.165], [s * 0.76, 2.25, 0.13, 0.165]], RED, 5)));
    out.push(hand(h, 0.12, skinTone));
  }
  out.push(...tape(0.2, 2.92, 0.29, 1.95));
  out.push(limb([[0, 2.9, 0, 0.13], [0, 3.2, 0, 0.13]], skinTone, 6));
  const z = 0.33;
  const y = 3.6;
  const head = [upright([[3.12, 0.24, 0.26], [3.3, 0.33, 0.33], [3.98, 0.35, 0.34]], skinTone)];
  // Hair only over the ears, a nose long enough to carry the glasses.
  for (const s of [-1, 1]) {
    head.push(slab(0.12, 0.42, 0.42, hair, s * 0.36, 3.5, -0.1), plaque(0.17, 0.05, 8, BRASS, s * 0.19, y, z), plaque(0.13, 0.07, 8, 0xffffff, s * 0.19, y, z), plaque(0.075, 0.09, 6, INK, s * 0.18, y - 0.01, z), mark(0.04, 0.04, 0xffffff, s * 0.18 + 0.025, y + 0.02, z + 0.05), mark(0.28, 0.1, skinTone, s * 0.19, y + 0.1, z + 0.055));
    head.push(limb([[s * 0.02, y - 0.25, z + 0.05, 0.075], [s * 0.24, y - 0.29, z + 0.07, 0.055], [s * 0.42, y - 0.2, z + 0.04, 0.035], [s * 0.46, y - 0.06, z + 0.02, 0.012]], hair, 4));
    head.push(slab(0.22, 0.05, 0.05, hair, 0, 0, 0).rotateZ(-s * 0.25).translate(s * 0.2, y + 0.2, z));
  }
  head.push(slab(0.36, 0.42, 0.12, hair, 0, 3.5, -0.32), limb([[0, y + 0.02, z - 0.02, 0.05], [0, y - 0.16, z + 0.26, 0.075], [0, y - 0.19, z, 0.05]], 0xe5a882, 4));
  head.push(mark(0.18, 0.045, 0x7a2f2f, 0, y - 0.41, z + 0.012), ...[-1, 1].map((s) => mark(0.08, 0.04, 0x7a2f2f, s * 0.115, y - 0.385, z + 0.012, s * 0.7)), ...pincushion(0.5, 3.94));
  out.push(...turned(head, 3.1, ...look));
  return out;
}

/** The master boatbuilder: as wide as a door, a sailor's shirt, a braid like a rope, a mallet up in one hand and a chisel in the other. */
export function masterBuilder(chisel: P3, look: readonly [number, number]): BufferGeometry[] {
  const skinTone = 0xc07f55;
  const hair = 0x3a2620;
  const out: BufferGeometry[] = [];
  for (const s of [-1, 1]) out.push(slab(0.52, 0.75, 0.52, 0x8a5636, s * 0.34, 0, 0), cloth(slab(0.56, 0.5, 0.5, NAVY, s * 0.34, 0.7, 0)));
  const stripes = (p: Vector3): number => (Math.floor(p.y / 0.2) % 2 ? CREAM : 0x2f6fb0);
  const cuts = Array.from({ length: 7 }, (_, k): readonly [number, number, number] => [1.05 + k * 0.2, 0.68 + Math.sin(k / 6 * 1.9) * 0.17, 0.44 - k * 0.012]);
  out.push(cloth(upright([...cuts, [2.36, 0.42, 0.3]], stripes)));
  // An apron, its pocket with a folding rule.
  out.push(tag(slab(0.95, 1.2, 0.08, 0x2b3a5c, 0, 0.75, 0.46), Surface.cloth), slab(0.5, 0.3, 0.08, 0x3d5078, 0, 1.12, 0.51), slab(0.09, 0.36, 0.05, YELLOW, 0.12, 1.24, 0.53));
  const up: P3 = [1.28, 3.02, 0.3];
  const arm = (shoulder: P3, elbow: P3, end: P3): void => {
    const cuff = [0, 1, 2].map((k) => elbow[k]! + (end[k]! - elbow[k]!) * 0.4) as unknown as P3;
    out.push(cloth(limb([[...shoulder, 0.3], [...elbow, 0.27], [...cuff, 0.29]], 0x2f6fb0, 6)));
    out.push(limb([[...cuff, 0.22], [...end, 0.17]], skinTone, 6), hand(end, 0.19, skinTone));
  };
  arm([0.82, 2.08, 0], [1.38, 2.12, 0.12], up);
  arm([-0.82, 2.08, 0], [-1.16, 1.62, 0.3], chisel);
  out.push(tag(limb([[up[0], up[1] - 0.35, up[2] - 0.02, 0.075], [up[0] - 0.06, up[1] + 0.85, up[2] + 0.06, 0.075]], 0xe0b07a, 5), Surface.wood));
  out.push(tag(limb([[up[0] - 0.52, up[1] + 0.8, up[2] + 0.06, 0.3], [up[0] + 0.4, up[1] + 0.86, up[2] + 0.06, 0.3]], (_, n) => (Math.abs(n.x) > 0.8 ? 0x8a5636 : 0xe0a868), 8), Surface.wood));
  out.push(limb([[chisel[0], chisel[1] + 0.36, chisel[2], 0.1], [chisel[0], chisel[1] + 0.02, chisel[2], 0.1]], YELLOW, 6), slab(0.17, 0.34, 0.07, STEEL, chisel[0], chisel[1] - 0.5, chisel[2]));
  const z = 0.43;
  const y = 2.82;
  const head = [upright([[2.3, 0.4, 0.38], [2.45, 0.48, 0.43], [3.16, 0.48, 0.43]], skinTone, 0.2), slab(1.06, 0.62, 0.62, hair, 0, 2.62, -0.2), ...face(y, z, 0.21, hair, 0.22)];
  for (const s of [-1, 1]) head.push(plaque(0.09, 0.015, 8, 0xd9776a, s * 0.31, y - 0.17, z));
  head.push(slab(0.15, 0.13, 0.12, 0xb06d45, 0, y - 0.14, z + 0.04), limb([[0.5, 3.0, 0.42, 0.035], [0.54, 3.06, -0.25, 0.035]], YELLOW, 6));
  head.push(...paperBoat(0.98, 3.12, -0.02));
  // The braid over the shoulder, tied off in red.
  const braid: readonly P3[] = [[-0.5, 2.62, 0.05], [-0.6, 2.36, 0.34], [-0.56, 2.08, 0.5], [-0.52, 1.8, 0.54]];
  braid.forEach((b, i) => out.push(facet(new IcosahedronGeometry(0.19 - i * 0.015, 0), i % 2 ? 0x4b332a : hair, ...b)));
  out.push(slab(0.18, 0.1, 0.18, RED, -0.5, 1.58, 0.54), slab(0.16, 0.18, 0.14, hair, -0.5, 1.42, 0.54, 0.7));
  out.push(...turned(head, 2.3, ...look));
  return out;
}

/** The tailor's apprentice: a small one cross-legged as tailors sit, two puffs of hair under a pincushion a size too big, a jacket on the knees, the needle drawn up to `needle`. */
export function apprenticeTailor(needle: P3, look: readonly [number, number]): BufferGeometry[] {
  const skinTone = 0x8f5d3f;
  const hair = 0x2a2030;
  const out: BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    out.push(cloth(limb([[s * 0.2, 0.2, -0.1, 0.19], [s * 0.74, 0.22, 0.3, 0.17], [-s * 0.12, 0.13, 0.58, 0.13]], 0x3f7fb8, 5)));
    out.push(slab(0.34, 0.2, 0.24, CREAM, -s * 0.24, 0.02, 0.6));
  }
  out.push(cloth(upright([[0.05, 0.36, 0.27], [0.85, 0.36, 0.26], [0.98, 0.2, 0.18]], 0x57b894)));
  // The jacket on the knees: yellow, one sleeve hanging down, a red button going on.
  out.push(cloth(skin([[[-0.6, 0.42, 0.12], [0.6, 0.42, 0.12], [0.66, 0.3, 0.7], [-0.66, 0.3, 0.7]], [[-0.55, 0.5, 0.14], [0.55, 0.5, 0.14], [0.6, 0.38, 0.72], [-0.6, 0.38, 0.72]]].map((r) => r.map((q) => new Vector3(...(q as [number, number, number])))), YELLOW)));
  out.push(cloth(slab(0.95, 0.52, 0.09, YELLOW, 0, -0.16, 0.76)), cloth(slab(0.28, 0.62, 0.12, 0xe0a92f, -0.62, -0.22, 0.72)), plaque(0.1, 0.05, 8, RED, 0.12, 0.12, 0.81), plaque(0.1, 0.05, 8, RED, 0.12, -0.06, 0.81));
  const stitch: P3 = [0.12, 0.46, 0.5];
  out.push(cloth(limb([[-0.36, 0.84, 0, 0.13], [-0.58, 0.5, 0.2, 0.11]], 0x57b894, 5)), limb([[-0.58, 0.5, 0.2, 0.09], [-0.2, 0.5, 0.52, 0.08]], skinTone, 6), hand([-0.16, 0.5, 0.54], 0.1, skinTone));
  out.push(cloth(limb([[0.36, 0.84, 0, 0.13], [0.66, 0.78, 0.2, 0.11]], 0x57b894, 5)), limb([[0.66, 0.78, 0.2, 0.09], [needle[0], needle[1] - 0.06, needle[2], 0.08]], skinTone, 6), hand(needle, 0.1, skinTone));
  out.push(limb([[needle[0] + 0.06, needle[1] - 0.12, needle[2] + 0.1, 0.035], [needle[0] - 0.16, needle[1] + 0.42, needle[2] + 0.1, 0.008]], STEEL, 5));
  out.push(limb([[needle[0] + 0.06, needle[1] - 0.12, needle[2] + 0.1, 0.014], [...stitch, 0.014]], RED, 3));
  out.push(...tape(0.17, 0.95, 0.29, 0.55));
  const z = 0.37;
  const head = [upright([[0.98, 0.34, 0.33], [1.1, 0.4, 0.37], [1.7, 0.4, 0.37]], skinTone, 0.18), slab(0.86, 0.46, 0.5, hair, 0, 1.28, -0.2), ...face(1.36, z, 0.18, hair, 0.16)];
  for (const s of [-1, 1]) head.push(facet(new IcosahedronGeometry(0.29, 1), hair, s * 0.55, 1.5, -0.12), slab(0.12, 0.1, 0.16, PURPLE, s * 0.39, 1.46, -0.12));
  head.push(...pincushion(0.45, 1.66));
  out.push(...turned(head, 1.0, look[0], look[1], -0.06));
  return out;
}

/** The boatbuilder's apprentice: a thin kid in blue dungarees and boots, ginger hair on end round a paper boat, a brush as long as an oar whose tip is at `tip`. */
export function apprenticeBuilder(tip: P3, look: readonly [number, number]): BufferGeometry[] {
  const skinTone = 0xf3cba6;
  const hair = 0xd9682b;
  const denim = 0x3b6fb5;
  const out: BufferGeometry[] = [];
  for (const s of [-1, 1]) out.push(slab(0.3, 0.42, 0.4, YELLOW, s * 0.2, 0, 0.03), cloth(slab(0.27, 0.62, 0.3, denim, s * 0.19, 0.4, 0)));
  out.push(cloth(upright([[0.95, 0.35, 0.24], [1.35, 0.34, 0.24], [1.8, 0.36, 0.24], [1.9, 0.2, 0.17]], (p) => (p.y > 1.38 ? CREAM : denim))));
  out.push(cloth(slab(0.46, 0.38, 0.05, denim, 0, 1.32, 0.25)), plaque(0.05, 0.03, 6, BRASS, -0.17, 1.62, 0.27), plaque(0.05, 0.03, 6, BRASS, 0.17, 1.62, 0.27));
  for (const s of [-1, 1]) out.push(cloth(slab(0.1, 0.26, 0.54, denim, s * 0.2, 1.64, 0)));
  for (const [x, y, r] of [[-0.1, 1.46, 0.06], [0.2, 0.85, 0.07], [0.1, 1.12, 0.045]] as const) out.push(plaque(r, 0.03, 6, RED, x, y, x === 0.2 ? 0.14 : 0.26));
  // Both hands on the brush, from behind the hip to its tip.
  const butt = new Vector3(0.42, 1.15, -0.35);
  const end = new Vector3(...tip);
  const at = (k: number): P3 => { const q = butt.clone().lerp(end, k); return [q.x, q.y, q.z]; };
  const [low, high] = [at(0.3), at(0.56)];
  out.push(tag(limb([[...at(0), 0.045], [...at(0.86), 0.045]], 0xe0b07a, 5), Surface.wood), limb([[...at(0.82), 0.075], [...at(0.89), 0.09]], STEEL, 6), limb([[...at(0.88), 0.1, 0.6], [...at(1), 0.05, 0.6]], RED, 6));
  for (const [s, h] of [[1, low], [-1, high]] as const) {
    const e: P3 = [s * 0.64, 1.34, (h[2] + 0.1) * 0.4 - 0.05];
    out.push(cloth(limb([[s * 0.38, 1.74, 0, 0.14], [(s * 0.38 + e[0]) / 2, 1.56, e[2] / 2, 0.13]], CREAM, 6)), limb([[(s * 0.38 + e[0]) / 2, 1.56, e[2] / 2, 0.09], [...e, 0.09], [...h, 0.08]], skinTone, 6), hand(h, 0.1, skinTone));
  }
  const z = 0.37;
  const head = [upright([[1.88, 0.33, 0.33], [2.0, 0.39, 0.37], [2.6, 0.39, 0.37]], skinTone, 0.18), slab(0.84, 0.36, 0.5, hair, 0, 2.28, -0.18), ...face(2.26, z, 0.17, hair, 0.2)];
  for (let k = 0; k < 7; k++) {
    const a = Math.PI * (0.5 + (k / 6) * 1.0) + Math.PI / 2;
    head.push(limb([[Math.sin(a) * 0.32, 2.5, Math.cos(a) * 0.3, 0.14], [Math.sin(a) * 0.62, 2.62 + (k % 2) * 0.1, Math.cos(a) * 0.56, 0.02]], hair, 4));
  }
  for (const s of [-1, 1]) for (const [dx, dy] of [[0.24, -0.12], [0.31, -0.17], [0.19, -0.18]] as const) head.push(mark(0.035, 0.035, 0xc98a5e, s * dx, 2.26 + dy, z + 0.008));
  head.push(slab(0.14, 0.05, 0.03, RED, 0.24, 2.05, z), ...paperBoat(0.78, 2.56, -0.02));
  out.push(...turned(head, 1.9, look[0], look[1], 0.07));
  return out;
}

export { PLUM, PURPLE, BRASS, INK, painted };

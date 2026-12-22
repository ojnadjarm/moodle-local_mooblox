import { BoxGeometry, ConeGeometry, CylinderGeometry, IcosahedronGeometry, OctahedronGeometry, type BufferGeometry, type Material } from 'three';
import { alternate, gore, lathe } from '../world/landmarks/shapes';
import { Parts } from '../world/props/parts';
import { seededRandom } from '../world/random';

/** What stands on the horizon, in metres from the waterline, each facing +z: decoration only, rough shapes. */
const STONE = 0x8f87a6;
const STONE_LIT = 0xb5adc4;
const MOSS = 0x6fa85c;
const SAND = 0xe6cf98;
const LEAF = 0x4f9a5a;
const NIGHT = 0x4a4470;
const PAGE = 0xfff6e0;
const GLOW = 0xffc65a;

const ball = (r: number, sy = 1, detail = 1): BufferGeometry => new IcosahedronGeometry(r, detail).scale(1, sy, 1);

/** A low isle of `r` m with a sandy foot. */
function isle(p: Parts, r: number, h: number, top = MOSS, x = 0, z = 0): void {
  p.add(new CylinderGeometry(r * 0.86, r * 1.05, 3.2, 11), SAND, x, 0.4, z);
  p.add(new CylinderGeometry(r * 0.5, r * 0.88, h, 9), top, x, 1.6 + h / 2, z, 0.3);
}

/** A stone giant built like the kids themselves, waist-deep in the sea, head bent over an open book. */
function reader(p: Parts): void {
  isle(p, 40, 5);
  p.box(36, 48, 24, STONE, 0, 24, -8);
  p.box(32, 30, 28, STONE_LIT, 0, 63, -4, 0, 0.18);
  p.box(35, 9, 31, MOSS, 0, 79, -7, 0, 0.18);
  p.box(35, 16, 9, MOSS, 0, 70, -20, 0, 0.18);
  p.add(ball(8, 0.8), LEAF, -12, 85, -8);
  const leaf = (w: number, h: number, d: number, side: number): BufferGeometry => new BoxGeometry(w, h, d).translate(side * (w / 2), 0, 0).rotateZ(side * 0.24);
  for (const s of [-1, 1]) {
    p.box(6, 5, 2, NIGHT, s * 7.5, 60, 11.6, 0, 0.18);
    p.box(9, 2.4, 3, MOSS, s * 7.5, 66, 11.6, 0, 0.18);
    p.box(11, 30, 14, STONE_LIT, s * 24.5, 32, -6, 0, -0.4);
    p.add(leaf(38, 30, 3, s), 0x1f62c4, s * 0.4, 24, 26, s * 0.3);
    p.add(leaf(35, 33, 5, s), PAGE, s * 0.4, 26.6, 22, s * 0.3);
    p.box(9, 11, 8, STONE_LIT, s * 34, 27, 17);
  }
  p.box(4, 31, 4, GLOW, 0, 24, 27.6);
}

/** A volcano, lava in its cracks, a slow plume. */
function volcano(p: Parts): void {
  p.add(lathe([[52, -2], [44, 3], [27, 20], [15, 40], [11, 47], [7, 43], [0, 42]], 11, 0x7c6680, 0, 0, 0, false), null, 0, 0, 0);
  p.add(new CylinderGeometry(9.5, 7, 2, 11), GLOW, 0, 45.6, 0);
  for (const [a, len] of [[0.3, 24], [1.5, 17], [-1.1, 20], [2.8, 22], [4.2, 16]] as const) p.add(new BoxGeometry(3, len, 2), 0xff7a3c, Math.sin(a) * 18, 36 - len * 0.18, Math.cos(a) * 18, a, -0.6);
  ([[2, 54, 8], [8, 65, 11], [19, 77, 14], [35, 87, 16]] as const).forEach(([x, y, r]) => p.add(ball(r, 0.8), 0xe9dff0, x, y, 0));
}

/** The oldest tree in the world, in bloom. */
function tree(p: Parts): void {
  isle(p, 30, 8);
  p.add(lathe([[14, 0], [7.5, 9], [5.5, 24], [6.5, 38], [9, 46]], 9, 0x7a5570, 0, 6, 0, false), null, 0, 0, 0);
  for (const [x, y, z, r, k] of [[0, 66, 0, 23, 0xf5a3c7], [-23, 56, 4, 17, 0xe98bb6], [23, 57, -3, 18, 0xe98bb6], [-11, 77, -4, 15, 0xffbfd9], [14, 76, 5, 14, 0xffbfd9], [3, 52, 14, 14, 0xe98bb6]] as const) p.add(ball(r, 0.72), k, x, y, z);
}

/** Islands that never came down: rocks afloat in the air, a waterfall off the largest. */
function floating(p: Parts): void {
  for (const [x, y, z, r, h] of [[0, 46, 0, 24, 34], [-36, 64, -8, 12, 17], [32, 70, 6, 10, 14], [44, 40, -4, 7, 10]] as const) {
    p.add(new ConeGeometry(r * 0.94, h, 8).rotateX(Math.PI), STONE, x, y - h / 2, z);
    p.add(new CylinderGeometry(r, r * 0.95, 4, 10), MOSS, x, y + 1.4, z);
    p.add(ball(r * 0.36, 0.9), LEAF, x - r * 0.3, y + r * 0.28 + 2, z);
    p.add(ball(r * 0.26, 0.9), LEAF, x + r * 0.35, y + r * 0.2 + 2, z);
  }
  p.box(5, 46, 1.6, 0xe4fbff, 8, 24, 20);
  p.add(ball(9, 0.4), 0xffffff, 8, 1.5, 20);
}

/** A sea turtle with a village on its back. */
function turtle(p: Parts): void {
  p.add(alternate(lathe([[40, -2], [41, 3], [34, 13], [20, 20], [0, 23]], 12, 0x5a8f56, 0, 0, 0, false), 0x7fae62, gore(5)), null, 0, 0, 0);
  p.add(lathe([[42, 0], [44, 2.4], [40, 4.6]], 12, SAND, 0, 0, 0, false), null, 0, 0, 0);
  p.add(new CylinderGeometry(7, 9, 26, 8), 0x86b99a, 46, 8, 0, 0, 0, -0.75);
  p.add(ball(11, 0.8), 0x9ccbaa, 60, 20, 0);
  for (const s of [-1, 1]) {
    p.add(ball(1.7), NIGHT, 66, 23, s * 7);
    p.add(new ConeGeometry(9, 34, 5).scale(1, 1, 0.3).rotateZ(-1.2), 0x86b99a, 28, 1.5, s * 40, -s * 0.5);
  }
  for (const [x, z, h] of [[-9, 4, 9], [3, -6, 13], [13, 6, 8], [-18, -5, 7]] as const) {
    const y = 23 - Math.abs(x) * 0.28;
    p.box(7, h, 7, PAGE, x, y + h / 2 - 2, z);
    p.add(new ConeGeometry(6.6, 6, 4).rotateY(Math.PI / 4), 0xf07a5f, x, y + h + 1, z);
  }
  for (const [x, z] of [[-26, 8], [22, -10], [-2, 15]] as const) p.add(ball(5), LEAF, x, 21, z);
}

/** A citadel of the old wizards, its windows still lit. */
function citadel(p: Parts): void {
  isle(p, 34, 14, STONE);
  for (const [x, z, r, h] of [[0, 0, 7.5, 58], [-14, 4, 5.5, 38], [13, 3, 5.5, 44], [-23, -3, 4.5, 26], [23, -2, 4.5, 30], [5, 12, 4.5, 28]] as const) {
    p.add(new CylinderGeometry(r * 0.86, r, h, 8), STONE_LIT, x, 8 + h / 2, z);
    p.add(new CylinderGeometry(r * 1.25, r * 0.9, 3, 8), STONE, x, 8 + h, z);
    p.add(new ConeGeometry(r * 1.3, r * 2.7, 8), NIGHT, x, 9.5 + h + r * 1.35, z);
    for (const s of [-1, 1]) p.box(1.8, 4.4, 1.2, GLOW, x + s * r * 0.35, 8 + h * 0.76, z + r * 0.86);
  }
  p.box(44, 13, 7, STONE, 0, 14, 3);
}

/** Crystals grown out of the sea. */
function crystals(p: Parts): void {
  isle(p, 24, 5, STONE);
  for (const [x, z, r, h, tilt, k] of [[0, 0, 8, 58, 0.06, 0x67dbe8], [-12, 3, 6, 38, 0.38, 0x8f7be8], [12, -2, 6.5, 44, -0.3, 0x55bfe0], [-21, -4, 4, 24, 0.62, 0x67dbe8], [21, 4, 4, 26, -0.58, 0xa78bf0], [4, 10, 4, 24, -0.12, 0x9be9f0]] as const)
    p.add(new OctahedronGeometry(1).scale(r, h / 1.5, r), k, x, 6 + h * 0.25, z, 0.4, 0, tilt);
}

/** Needles of rock with grass on their heads. */
function stacks(p: Parts): void {
  for (const [x, z, r, h] of [[0, 0, 11, 50], [-20, 6, 8, 33], [19, -4, 9, 40], [34, 6, 6, 20], [-35, -2, 6, 17]] as const) {
    p.add(new CylinderGeometry(r * 0.8, r, h, 7), 0xb08a86, x, h / 2 - 2, z, x);
    p.add(new CylinderGeometry(r * 0.96, r * 0.76, 4, 7), MOSS, x, h - 1, z, x);
    p.add(ball(r * 0.45, 0.8), LEAF, x + r * 0.2, h + r * 0.2, z);
  }
}

/** A far coast: a long ridge of mountains, snow on the tall ones. */
function range(p: Parts): void {
  const rand = seededRandom(91);
  for (let i = 0; i < 13; i++) {
    const t = i / 12 - 0.5;
    const h = (24 + rand() * 40) * (1 - Math.abs(t) * 1.25) + 8;
    const r = h * (0.95 + rand() * 0.45);
    const x = t * 270;
    const z = (rand() - 0.5) * 24;
    p.add(new ConeGeometry(r, h, 6), i % 3 ? 0x7f93a8 : 0x8a9fae, x, h / 2 - 2, z, rand() * 3);
    if (h > 42) p.add(new ConeGeometry(r * 0.32, h * 0.32, 6), 0xffffff, x, h * 0.845 - 1.6, z, 0);
  }
}

/** A hot-air balloon, 14 m across. */
function balloon(p: Parts): void {
  p.add(alternate(lathe([[1.6, 0], [3.6, 3.2], [6.6, 8], [7, 11.5], [5.4, 15.4], [2.6, 17.4], [0, 17.8]], 12, 0xf07a5f), PAGE, gore(7)), null, 0, 0, 0);
  p.box(2.6, 2.2, 2.6, 0x8a5636, 0, -4, 0);
  for (const s of [-1, 1]) p.box(0.25, 4, 0.25, 0x8a5636, s * 1.1, -1.6, 0);
}

export const FAR_KINDS = { reader, volcano, tree, floating, turtle, citadel, crystals, stacks, range, balloon } as const;
export type FarKind = keyof typeof FAR_KINDS;

/** One kind's geometry (position, normal, colour). */
export function farGeometry(kind: FarKind): BufferGeometry {
  const p = new Parts();
  FAR_KINDS[kind](p);
  const g = p.mesh(`far-${kind}`, undefined as unknown as Material).geometry;
  return kind === 'turtle' ? g.rotateY(Math.PI) : g;
}

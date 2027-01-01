import { IcosahedronGeometry, Quaternion, Vector3, type BufferGeometry } from 'three';
import { facet, plaque } from '../landmarks/shapes';
import { tag } from '../loft';
import { Surface } from '../surfaces';
import { BRASS, limb } from './bits';
import { cloth, CREAM, face, hand, INK, mark, paperBoat, pincushion, PURPLE, RED, slab, STEEL, tape, upright, YELLOW, type P3, type Worker } from './people';

/** The two masters of the hub's big shops, feet at y 0, facing +z, twice a kid's height. */

/** The master tailor: thin as a needle, round glasses, a curled moustache, sleeves rolled into armbands; both hands lie on the cloth at `hands`. */
export function masterTailor(hands: readonly [P3, P3]): Worker {
  const skinTone = 0xf0c39a;
  const hair = 0x8d93a8;
  const body: BufferGeometry[] = [];
  const arms: BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    body.push(cloth(limb([[s * 0.17, 1.8, 0, 0.17], [s * 0.2, 0.12, 0, 0.12]], 0x3a3560, 5)));
    body.push(limb([[s * 0.2, 0.09, -0.14, 0.12], [s * 0.24, 0.08, 0.55, 0.04]], INK, 4));
    const h = hands[s < 0 ? 0 : 1]!;
    const elbow: P3 = [s * 0.86, 2.12, 0.16];
    arms.push(cloth(limb([[s * 0.36, 2.78, 0, 0.15], [...elbow, 0.13], [h[0], h[1] + 0.12, h[2] - 0.08, 0.1]], CREAM, 5)));
    arms.push(cloth(limb([[s * 0.66, 2.38, 0.1, 0.165], [s * 0.76, 2.25, 0.13, 0.165]], RED, 5)), hand(h, 0.12, skinTone));
  }
  // A long waistcoat over a cream shirt.
  body.push(cloth(upright([[1.55, 0.38, 0.27], [1.95, 0.3, 0.22], [2.75, 0.42, 0.26], [2.98, 0.24, 0.18]], (p, n) => (n.z > 0.6 && Math.abs(p.x) < 0.08 && p.y > 2.2 ? CREAM : PURPLE))));
  for (let k = 0; k < 3; k++) body.push(plaque(0.045, 0.04, 6, BRASS, 0, 1.85 + k * 0.27, 0.26));
  body.push(...tape(0.2, 2.92, 0.29, 1.95), limb([[0, 2.9, 0, 0.13], [0, 3.2, 0, 0.13]], skinTone, 6));
  const [z, y] = [0.33, 3.6];
  const head = [upright([[3.12, 0.24, 0.26], [3.3, 0.33, 0.33], [3.98, 0.35, 0.34]], skinTone)];
  // Hair only over the ears, a nose long enough to carry the glasses.
  for (const s of [-1, 1]) {
    head.push(slab(0.12, 0.42, 0.42, hair, s * 0.36, 3.5, -0.1), plaque(0.17, 0.05, 8, BRASS, s * 0.19, y, z), plaque(0.13, 0.07, 8, 0xffffff, s * 0.19, y, z), plaque(0.075, 0.09, 6, INK, s * 0.18, y - 0.01, z), mark(0.04, 0.04, 0xffffff, s * 0.18 + 0.025, y + 0.02, z + 0.05), mark(0.28, 0.1, skinTone, s * 0.19, y + 0.1, z + 0.055));
    head.push(limb([[s * 0.02, y - 0.25, z + 0.05, 0.075], [s * 0.24, y - 0.29, z + 0.07, 0.055], [s * 0.42, y - 0.2, z + 0.04, 0.035], [s * 0.46, y - 0.06, z + 0.02, 0.012]], hair, 4));
    head.push(slab(0.22, 0.05, 0.05, hair, 0, 0, 0).rotateZ(-s * 0.25).translate(s * 0.2, y + 0.2, z), mark(0.08, 0.04, 0x7a2f2f, s * 0.115, y - 0.385, z + 0.012, s * 0.7));
  }
  head.push(slab(0.36, 0.42, 0.12, hair, 0, 3.5, -0.32), limb([[0, y + 0.02, z - 0.02, 0.05], [0, y - 0.16, z + 0.26, 0.075], [0, y - 0.19, z, 0.05]], 0xe5a882, 4));
  head.push(mark(0.18, 0.045, 0x7a2f2f, 0, y - 0.41, z + 0.012), ...pincushion(0.5, 3.94));
  return { body, head, neck: [0, 3.1, 0], arms, joint: [0, 2.78, 0] };
}

/** The boatbuilder's strike, off the shoulder: the mallet held up, the swing out in front, and down on the chisel; laid back on the shoulder for a rest. */
const SHOULDER: P3 = [0.82, 2.08, 0];
const UP: P3 = [1.28, 3.02, 0.3];
const HEAD: P3 = [UP[0] - 0.05, UP[1] + 0.78, UP[2] + 0.05];
export const CHISEL: P3 = [-0.62, 1.66, 1.06];
const aim = (to: P3): Quaternion => new Quaternion().setFromUnitVectors(new Vector3(...HEAD).sub(new Vector3(...SHOULDER)).normalize(), new Vector3(...to).sub(new Vector3(...SHOULDER)).normalize());
export const SWING_OUT = aim([0.6, 2.95, 1.5]);
export const LAID_BACK = aim([1.15, 3.5, -1.1]);
export const SWING_DOWN = aim([CHISEL[0], CHISEL[1] + 0.36 + 0.36, CHISEL[2]]);

/** The master boatbuilder: as wide as a door, a sailor's shirt, a braid like a rope, a paper boat for a hat; one hand holds the chisel, the other swings the mallet. */
export function masterBuilder(): Worker {
  const skinTone = 0xc07f55;
  const hair = 0x3a2620;
  const navy = 0x24477a;
  const body: BufferGeometry[] = [];
  for (const s of [-1, 1]) body.push(slab(0.52, 0.75, 0.52, 0x8a5636, s * 0.34, 0, 0), cloth(slab(0.56, 0.5, 0.5, navy, s * 0.34, 0.7, 0)));
  const cuts = Array.from({ length: 7 }, (_, k): readonly [number, number, number] => [1.05 + k * 0.2, 0.68 + Math.sin((k / 6) * 1.9) * 0.17, 0.44 - k * 0.012]);
  body.push(cloth(upright([...cuts, [2.36, 0.42, 0.3]], (p) => (Math.floor(p.y / 0.2) % 2 ? CREAM : 0x2f6fb0))));
  // An apron, its pocket with a folding rule.
  body.push(cloth(slab(0.95, 1.2, 0.08, 0x2b3a5c, 0, 0.75, 0.46)), slab(0.5, 0.3, 0.08, 0x3d5078, 0, 1.12, 0.51), slab(0.09, 0.36, 0.05, YELLOW, 0.12, 1.24, 0.53));
  const arm = (shoulder: P3, elbow: P3, end: P3): BufferGeometry[] => {
    const cuff = new Vector3(...elbow).lerp(new Vector3(...end), 0.4).toArray();
    return [cloth(limb([[...shoulder, 0.3], [...elbow, 0.27], [...cuff, 0.29]], 0x2f6fb0, 6)), limb([[...cuff, 0.22], [...end, 0.17]], skinTone, 6), hand(end, 0.19, skinTone)];
  };
  const [cx, cy, cz] = CHISEL;
  body.push(...arm([-0.82, 2.08, 0], [-1.12, 1.62, 0.42], CHISEL));
  body.push(limb([[cx, cy + 0.36, cz, 0.1], [cx, cy + 0.02, cz, 0.1]], YELLOW, 6), slab(0.17, 0.4, 0.07, STEEL, cx, cy - 0.56, cz));
  const arms = arm(SHOULDER, [1.38, 2.12, 0.12], UP);
  arms.push(tag(limb([[UP[0], UP[1] - 0.35, UP[2] - 0.03, 0.075], [HEAD[0], HEAD[1] + 0.1, HEAD[2], 0.075]], 0xe0b07a, 5), Surface.wood));
  arms.push(tag(limb([[HEAD[0] - 0.38, HEAD[1] - 0.03, HEAD[2], 0.3], [HEAD[0] + 0.38, HEAD[1] + 0.03, HEAD[2], 0.3]], (_, n) => (Math.abs(n.x) > 0.8 ? 0x8a5636 : 0xe0a868), 8), Surface.wood));
  const [z, y] = [0.43, 2.82];
  const head = [upright([[2.3, 0.4, 0.38], [2.45, 0.48, 0.43], [3.16, 0.48, 0.43]], skinTone, 0.2), slab(1.06, 0.62, 0.62, hair, 0, 2.62, -0.2), ...face(y, z, 0.21, hair, 0.22)];
  for (const s of [-1, 1]) head.push(plaque(0.09, 0.015, 8, 0xd9776a, s * 0.31, y - 0.17, z));
  head.push(slab(0.15, 0.13, 0.12, 0xb06d45, 0, y - 0.14, z + 0.04), limb([[0.5, 3.0, 0.42, 0.035], [0.54, 3.06, -0.25, 0.035]], YELLOW, 6), ...paperBoat(0.98, 3.12, -0.02));
  // The braid over the shoulder, tied off in red.
  const braid: readonly P3[] = [[-0.5, 2.62, 0.05], [-0.6, 2.36, 0.34], [-0.56, 2.08, 0.5], [-0.52, 1.8, 0.54]];
  braid.forEach((b, i) => body.push(facet(new IcosahedronGeometry(0.19 - i * 0.015, 0), i % 2 ? 0x4b332a : hair, ...b)));
  body.push(slab(0.18, 0.1, 0.18, RED, -0.5, 1.58, 0.54), slab(0.16, 0.18, 0.14, hair, -0.5, 1.42, 0.54, 0.7));
  return { body, head, neck: [0, 2.3, 0], arms, joint: SHOULDER };
}

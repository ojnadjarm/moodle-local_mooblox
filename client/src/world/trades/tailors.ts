import { Color, Vector3, type BufferGeometry } from 'three';
import type { NameBoard, ShopParts } from '../../hub/hub-shops';
import { box, lathe, plaque, prism, without } from '../landmarks/shapes';
import { block, join, loft, painted, skin, tag } from '../loft';
import type { LookPalette } from '../look';
import { PropColour } from '../props/prop-shapes';
import { Surface, type SurfaceId } from '../surfaces';
import { ring } from '../../hub/hub-shops';
import { limb } from './tube';
import { apprenticeTailor, BRASS, CREAM, masterTailor, PLUM, PURPLE, RED, STEEL, YELLOW } from './people';

/** The two tailors' shops, front +z, ground y 0: a sewing machine to live in, and the spool of thread off its top. */

type P3 = readonly [number, number, number];
const LIT = PropColour.lamp;
const TEAL = 0x2fa39a;
const CORAL = 0xf07a5f;
const PLUM_LIT = 0x6a4bb8;
/** The thread both shops sew with, from the machine's spool to every stitch. */
const THREAD = 0xee5350;
const as = (s: SurfaceId, ...g: BufferGeometry[]): BufferGeometry[] => g.map((x) => tag(x, s));
const standing = (g: BufferGeometry): BufferGeometry => without(g, 0, -1, 0);
const front = (...a: Parameters<typeof box>): BufferGeometry => without(box(...a), 0, 0, -1);
const at = (g: BufferGeometry[], x: number, y: number, z: number, yaw = 0, k = 1): BufferGeometry[] => g.map((q) => q.scale(k, k, k).rotateY(yaw).translate(x, y, z));

/** A spool of thread standing on y 0: a wooden foot and head, thread wound between them in `turns`, open between ±`gap` (rad) round +z. */
function spool(r: number, h: number, rim: number, turns: number, sides: number, thread: number, wood: number, gap = 0): BufferGeometry[] {
  const [y0, y1] = [rim, h - rim];
  const step = (y1 - y0) / turns;
  const profile = Array.from({ length: turns * 2 + 1 }, (_, k): [number, number] => [r + (k % 2 ? step * 0.28 : 0), y0 + (k * step) / 2]);
  return [
    ...as(Surface.wood, standing(prism(r * 1.27, r * 1.27, rim, 14, wood))),
    ...as(Surface.wood, prism(r * 1.2, r * 1.27, rim, 14, wood, 0, y1)),
    ...as(Surface.cloth, lathe(profile, sides, thread, 0, 0, 0, false, gap, Math.PI * 2 - gap * 2)),
  ];
}

export const MACHINE_NAME: NameBoard = { y: 5.35, z: 0.98, w: 2.5, h: 1.25 };
/** The machine: the table's top, the pillar it stands on (x), the arm's axis and where the needle comes down. */
const BENCH = 1.28;
const PILLAR = 2.35;
const ARM = { y: 5.4, z: -0.25 } as const;
const NEEDLE = { x: -2.55, z: 0.66 } as const;

/**
 * The Tailor Shop: a sewing machine as big as a house. The door is in its pillar, its arm is the roof over the workroom, the
 * needle comes down on the table where the tailor leads the cloth; what is sewn runs off the table as the carpet to the door spot.
 */
export function machineShop(p: LookPalette): ShopParts {
  const solid: BufferGeometry[] = [];
  const trim: BufferGeometry[] = [];
  // Floor, and the cloth store that closes the back: rolls on two shelves.
  solid.push(...as(Surface.rock, standing(box(7.4, 0.16, 4.3, p.stoneDark, 0, 0, -0.3))));
  solid.push(...as(Surface.wood, front(4.7, 4.5, 0.16, p.wood, -1.15, 0.16, -2.2), box(0.22, 4.6, 0.9, p.woodDark, -3.45, 0.16, -1.85)));
  for (const y of [1.55, 2.95, 4.3]) solid.push(...as(Surface.wood, box(4.7, 0.12, 0.85, p.woodDark, -1.15, y, -1.8)));
  const store: BufferGeometry[] = [];
  const rolls: readonly (readonly number[])[] = [[CORAL, YELLOW, TEAL], [TEAL, 0x2f7fe0, CORAL]];
  rolls.forEach((row, j) => row.forEach((c, i) => {
    const x = -2.65 + i * 1.5;
    const y = 1.67 + j * 1.4;
    for (const [dy, dz, tone] of [[0.3, 0, c], [0.82, -0.12, row[(i + 1) % 3]!]] as const) store.push(...as(Surface.cloth, limb([[x - 0.66, y + dy, -1.72 + dz, 0.27], [x + 0.66, y + dy, -1.72 + dz, 0.27]], tone, 6)));
  }));
  solid.push(join(store));
  // The pillar: the door, a round window where the machine has its stitch dial.
  const pillar = (cuts: readonly (readonly [number, number, number])[]): BufferGeometry => loft(cuts.map(([y, w, d]) => ({ z: y, y: 0.35, w, h: d, c: 0.28 })), (_, n) => (n.y > 0.5 || n.z > 0.5 ? PLUM_LIT : PLUM)).rotateX(-Math.PI / 2).translate(PILLAR, 0, 0);
  solid.push(pillar([[0.16, 1.3, 1.75], [0.5, 1.3, 1.75], [0.62, 1.12, 1.55], [3.9, 1.0, 1.42], [4.7, 1.12, 1.42], [6.15, 1.12, 1.36], [6.5, 0.8, 1.0]]));
  const pz = 1.16;
  solid.push(...as(Surface.rock, standing(box(1.7, 0.3, 0.6, p.trim, PILLAR, 0, 1.75))));
  solid.push(...as(Surface.wood, front(1.5, 2.2, 0.2, BRASS, PILLAR, 0.5, pz + 0.05), plaque(0.75, 0.2, 14, BRASS, PILLAR, 2.7, pz + 0.05), front(1.2, 2.2, 0.28, RED, PILLAR, 0.5, pz + 0.05), plaque(0.6, 0.28, 14, RED, PILLAR, 2.7, pz + 0.05)));
  solid.push(plaque(0.32, 0.34, 10, LIT, PILLAR, 2.55, pz + 0.05), plaque(0.09, 0.44, 6, BRASS, PILLAR + 0.42, 1.6, pz + 0.05));
  solid.push(plaque(0.62, 0.26, 16, BRASS, PILLAR, 5.0, 0.98), plaque(0.47, 0.32, 14, LIT, PILLAR, 5.0, 0.98), front(0.07, 0.94, 0.38, BRASS, PILLAR, 4.53, 0.98), front(0.94, 0.07, 0.38, BRASS, PILLAR, 4.965, 0.98));
  // The arm out to the head: slim over the workroom, brass lines along its edges.
  const arm = [[1.6, 1.0, 1.12], [0.9, 0.82, 1.08], [-1.4, 0.76, 1.05], [-1.9, 0.98, 1.14], [-3.35, 0.98, 1.14], [-3.62, 0.72, 0.85]] as const;
  solid.push(loft([...arm].reverse().map(([x, h, d]) => ({ z: x, y: ARM.y, x: -ARM.z, w: d, h, c: 0.3 })), (_, n) => (n.y > 0.4 || n.x < -0.8 ? PLUM_LIT : PLUM)).rotateY(Math.PI / 2));
  solid.push(...[0.62, -0.5].map((dy) => front(2.7, 0.07, 0.1, BRASS, -0.2, ARM.y + dy - 0.03, 0.8)));
  // The head's front plate, the needle bar, foot and needle.
  solid.push(front(1.2, 1.35, 0.12, BRASS, -2.62, ARM.y - 0.72, 0.9), front(0.98, 1.13, 0.16, PLUM, -2.62, ARM.y - 0.61, 0.9));
  solid.push(join([prism(0.3, 0.36, 0.5, 8, BRASS, NEEDLE.x, 4.02, NEEDLE.z), prism(0.19, 0.19, 1.2, 8, STEEL, NEEDLE.x, 2.95, NEEDLE.z), prism(0.28, 0.22, 0.4, 8, BRASS, NEEDLE.x, 2.78, NEEDLE.z), prism(0.13, 0.02, 1.52, 6, 0xf2f5fb, NEEDLE.x, BENCH + 0.02, NEEDLE.z)]));
  solid.push(prism(0.08, 0.08, 2.7, 5, BRASS, NEEDLE.x, BENCH + 0.12, NEEDLE.z - 0.62), block(0.62, 0.1, 0.8, BRASS, NEEDLE.x, BENCH + 0.09, NEEDLE.z - 0.5));
  // The hand wheel on its end, the spool on its back, the thread from the spool through the guide to the needle's eye.
  const wheel = [limb([[3.45, 5.2, ARM.z, 0.16], [3.95, 5.2, ARM.z, 0.16]], BRASS, 6)];
  wheel.push(ring(1.05, 0.14, BRASS, 0, 0, 0, true).rotateY(Math.PI / 2).translate(3.8, 5.2, ARM.z));
  for (const a of [0.4, 0.4 + Math.PI / 2]) wheel.push(limb([[3.8, 5.2 + Math.cos(a), ARM.z + Math.sin(a), 0.08], [3.8, 5.2 - Math.cos(a), ARM.z - Math.sin(a), 0.08]], BRASS, 4));
  solid.push(join(wheel));
  solid.push(join(at(spool(0.62, 1.75, 0.2, 5, 10, THREAD, p.wood), 0.55, 6.1, ARM.z)), prism(0.1, 0.1, 0.3, 6, BRASS, 0.55, 7.85, ARM.z));
  solid.push(prism(0.07, 0.07, 0.75, 5, BRASS, -1.75, 6.25, ARM.z), prism(0.14, 0.14, 0.14, 6, BRASS, -1.75, 6.95, ARM.z));
  const line: readonly P3[] = [[0.1, 7.3, 0.3], [-1.75, 7.0, ARM.z + 0.05], [-2.62, 6.1, 0.98], [-2.62, 4.75, 1.05], [NEEDLE.x + 0.02, 2.45, NEEDLE.z + 0.26], [NEEDLE.x, 1.72, NEEDLE.z + 0.03]];
  trim.push(limb(line.map((q) => [...q, 0.035] as const), THREAD, 3));
  // The table: a thick top on two iron legs, the treadle between them.
  solid.push(...as(Surface.wood, box(4.9, 0.16, 1.7, p.wood, -1.1, BENCH - 0.18, 0.86)));
  const iron = 0x3d4158;
  for (const x of [-3.2, 0.8]) solid.push(limb([[x, BENCH - 0.2, 1.5, 0.09], [x, 0.7, 0.86, 0.09], [x, 0.18, 1.5, 0.09]], iron, 5), limb([[x, BENCH - 0.2, 0.2, 0.09], [x, 0.7, 0.86, 0.09], [x, 0.18, 0.2, 0.09]], iron, 5));
  solid.push(...as(Surface.metal, box(1.5, 0.09, 0.8, iron, -0.6, 0.36, 0.5)));
  // The cloth: patches sewn together, over the table, down its front and out to the kid's feet; the last row still loose.
  solid.push(join(patchwork()));
  // On the table: the big shears.
  for (const s of [-1, 1]) solid.push(limb([[0.62, BENCH + 0.05, 0.62, 0.075], [0.62 + s * 0.13, BENCH + 0.05, -0.2, 0.02]], STEEL, 4), ...ringFlat(0.62 + s * 0.17, BENCH + 0.05, 0.92, 0.15, RED));
  solid.push(join(at(masterTailor([[-0.72, 1.38, 0.86], [0.66, 1.38, 0.86]], [0.12, 0.06]), -0.95, 0.16, -0.4, 0, 0.9)));
  solid.push(join(at(jacketForm(p), 3.35, 0, 2.55, -0.35)));
  return { solid, trim };
}

/** A ring lying flat: a scissors' eye. */
function ringFlat(x: number, y: number, z: number, r: number, colour: number): BufferGeometry[] {
  const q = Array.from({ length: 6 }, (_, k): P3 => [x + Math.cos((k / 5) * Math.PI * 2) * r, y, z + Math.sin((k / 5) * Math.PI * 2) * r]);
  return q.slice(1).map((b, k) => limb([[...q[k]!, 0.045], [...b, 0.045]], colour, 3));
}

/** The patchwork's rows of [y, z, x shift], from under the needle to the carpet's end. */
const ROWS: readonly (readonly [number, number, number])[] = [[BENCH + 0.03, 0.05, 0], [BENCH + 0.03, 0.84, 0], [BENCH, 1.74, 0], [0.62, 1.88, 0.05], [0.18, 2.1, 0.12], [0.12, 2.9, 0.35]];
function patchwork(): BufferGeometry[] {
  const tones = [CORAL, CREAM, TEAL, YELLOW, PURPLE];
  const [w, n] = [0.86, 3];
  const x0 = -3.0;
  const out: BufferGeometry[] = [];
  const quad = (a: P3, b: P3, c: P3, d: P3, colour: number, up: Vector3): BufferGeometry => {
    const g = skin([[a, b, c, d].map((q) => new Vector3(...q)), [a, b, c, d].map((q) => new Vector3(...q).addScaledVector(up, 0.05))], colour);
    return tag(g, Surface.cloth);
  };
  for (let r = 0; r + 1 < ROWS.length; r++) {
    const [ya, za, sa] = ROWS[r]!;
    const [yb, zb, sb] = ROWS[r + 1]!;
    const up = new Vector3(0, zb - za, ya - yb).normalize();
    for (let i = 0; i < n; i++) {
      const xa = x0 + i * w;
      out.push(quad([xa + sa, ya, za], [xa + w + sa, ya, za], [xa + w + sb, yb, zb], [xa + sb, yb, zb], tones[(i * 2 + r * 3) % 5]!, up));
      // Big stitches over each seam.
      const mid = (k: number): Vector3 => new Vector3(xa + w * k + (sa + sb) / 2, (ya + yb) / 2, (za + zb) / 2).addScaledVector(up, 0.07);
      const len = Math.hypot(zb - za, yb - ya);
      for (const s of i < n - 1 ? [-0.25, 0.25] : []) {
        const q = mid(1).add(new Vector3((sb - sa) * s, (yb - ya) * s, (zb - za) * s));
        out.push(stitch(q, new Vector3(1, 0, 0), up));
      }
      if (len > 0.5 && r > 0) for (const s of [0.28, 0.72]) {
        const q = new Vector3(xa + sa + w * s, ya, za).addScaledVector(up, 0.07);
        out.push(stitch(q, new Vector3(0, yb - ya, zb - za).normalize(), up));
      }
    }
  }
  return out;
}

/** One stitch lying on cloth: `along` its thread, `up` off the cloth. */
function stitch(at: Vector3, along: Vector3, up: Vector3): BufferGeometry {
  const side = along.clone().cross(up).multiplyScalar(0.03);
  const [p, q] = [-0.12, 0.12].map((k) => at.clone().addScaledVector(up, 0.012).addScaledVector(along, k));
  const [a, b, d, e] = [p!.clone().sub(side), q!.clone().sub(side), q!.clone().add(side), p!.clone().add(side)];
  const c = new Color(THREAD);
  return painted([a, d, b, a, e, d].flatMap((v) => v.toArray()), Array.from({ length: 6 }, () => [c.r, c.g, c.b]).flat());
}

/** A form of the kids' own build in a jacket still missing a sleeve. */
function jacketForm(p: LookPalette): BufferGeometry[] {
  const out: BufferGeometry[] = [...as(Surface.wood, standing(prism(0.42, 0.5, 0.12, 8, p.woodDark)), prism(0.07, 0.07, 0.95, 6, p.woodDark, 0, 0.1))];
  const cloth = (g: BufferGeometry): BufferGeometry => tag(g, Surface.cloth);
  out.push(cloth(block(0.84, 1.0, 0.62, TEAL, 0, 1.5, 0)), cloth(block(0.9, 0.16, 0.68, 0x1f7a78, 0, 1.06, 0)), cloth(block(0.34, 0.9, 0.44, 0xe8d5b5, -0.6, 1.52, 0)), cloth(block(0.4, 0.98, 0.5, TEAL, 0.62, 1.5, 0)), cloth(block(0.42, 0.14, 0.52, YELLOW, 0.62, 1.08, 0)));
  for (let k = 0; k < 3; k++) out.push(plaque(0.07, 0.06, 6, YELLOW, 0.1, 1.28 + k * 0.26, 0.31));
  for (const s of [-1, 1]) out.push(cloth(block(0.2, 0.34, 0.06, YELLOW, 0, 0, 0).rotateZ(s * 0.35).translate(s * 0.13, 1.86, 0.32)));
  out.push(...as(Surface.wood, prism(0.14, 0.2, 0.2, 8, p.wood, 0, 2.0), prism(0.09, 0.12, 0.12, 8, BRASS, 0, 2.2)));
  // Pins where the sleeve will go.
  for (const y of [1.3, 1.6, 1.88]) out.push(limb([[-0.42, y, 0.3, 0.02], [-0.52, y, 0.42, 0.02]], RED, 3));
  return out;
}

export const SPOOL_NAME: NameBoard = { y: 3.86, z: 1.42, w: 1.9, h: 0.52 };
/** The spool's thread (radius, middle), its height, the seat and the top of the opening, half its width (rad). */
const SPOOL = { r: 1.5, z: -0.3, h: 4.75, seat: 1.02, top: 3.42, gap: 0.68 } as const;

/**
 * The small Tailor Shop: the machine's spool of thread, a kid's den: the apprentice sits cross-legged in the opening and sews with
 * thread straight off the house, through the needle that leans on it.
 */
export function spoolShop(p: LookPalette): ShopParts {
  const solid: BufferGeometry[] = [];
  const trim: BufferGeometry[] = [];
  const { r, z, h, seat, top, gap } = SPOOL;
  const rim = 0.36;
  const turns = 9;
  solid.push(...at(spool(r, h, rim, turns, 12, THREAD, p.wood, gap), 0, 0, z));
  // Below the seat and over the opening the thread goes on round the front.
  const step = (h - rim * 2) / turns;
  const wound = (from: number, to: number): BufferGeometry => tag(lathe(Array.from({ length: Math.round(((to - from) / step) * 2) + 1 }, (_, k): [number, number] => [r + ((k + Math.round(((from - rim) / step) * 2)) % 2 ? step * 0.28 : 0), from + (k * step) / 2]), 4, THREAD, 0, 0, z, false, -gap, gap * 2), Surface.cloth);
  solid.push(wound(rim, rim + step * 1.5), wound(rim + step * 7, h - rim));
  const open = rim + step * 7;
  // The room in it, lamp-lit.
  solid.push(tag(turnedIn(lathe([[r - 0.1, seat], [r - 0.1, top]], 9, 0xffeec2, 0, 0, 0, false, gap * 0.9, Math.PI * 2 - gap * 1.8)).translate(0, 0, z), Surface.plaster));
  solid.push(...as(Surface.wood, prism(r - 0.05, r - 0.05, 0.12, 12, p.wood, 0, seat - 0.12, z), prism(r - 0.03, r - 0.03, 0.1, 12, p.wood, 0, open - 0.1, z), box(2.1, 0.19, 0.6, p.wood, 0, seat - 0.16, z + r - 0.12), box(Math.sin(gap) * r * 2, 0.2, 0.44, p.woodDark, 0, open - 0.12, z + r - 0.26)));
  for (const s of [-1, 1]) solid.push(...as(Surface.wood, box(0.13, open - seat, 0.2, p.woodDark, s * (Math.sin(gap) * r + 0.02), seat, z + Math.cos(gap) * r + 0.02)));
  // The name on the paper band round the thread.
  solid.push(...as(Surface.wood, front(SPOOL_NAME.w + 0.12, SPOOL_NAME.h + 0.12, 0.2, p.woodDark, 0, SPOOL_NAME.y - SPOOL_NAME.h / 2 - 0.06, SPOOL_NAME.z - 0.12)));
  // The needle, taller than the shop, leaning on its head.
  const [foot, eye] = [[2.42, 0, 1.1], [1.62, 5.75, 0.55]] as const;
  const along = (k: number): P3 => [foot[0] + (eye[0] - foot[0]) * k, foot[1] + (eye[1] - foot[1]) * k, foot[2] + (eye[2] - foot[2]) * k];
  const steel = 0xf2f5fb;
  solid.push(limb([[...along(0), 0.03], [...along(0.16), 0.1], [...along(0.86), 0.12]], steel, 6));
  const e = along(0.93);
  for (const s of [-1, 1]) solid.push(limb([[...along(0.85), 0.09], [e[0] + s * 0.14, e[1], e[2], 0.055], [...along(1), 0.07]], steel, 5));
  // Off the top of the spool, through the eye, down and in to the apprentice's needle.
  const pull: P3 = [0.74, 2.42, 1.32];
  trim.push(limb([[0.95, h - rim - 0.2, z + 1.3, 0.032], [1.3, 4.95, 0.75, 0.032], [e[0], e[1], e[2] + 0.02, 0.032], [e[0] + 0.05, 4.3, 1.0, 0.032], [1.5, 3.45, 1.35, 0.032], [1.12, 2.8, 1.5, 0.032], [...pull, 0.032]], THREAD, 3));
  // A finished outfit on a peg out of the spool's head.
  solid.push(...as(Surface.wood, limb([[-1.4, h - 0.55, 0.3, 0.07], [-2.3, h - 0.45, 0.42, 0.06]], p.woodDark, 5)), ...at(outfit(), -2.2, h - 4.55, 0.42, -0.3));
  solid.push(join(at(apprenticeTailor([0.84, 1.62, 0.5], [0.1, 0.0]), -0.03, seat, z + r - 0.36, 0, 0.84)));
  return { solid, trim };
}

/** `g` seen from inside. */
function turnedIn(g: BufferGeometry): BufferGeometry {
  const [pos, nor] = [g.getAttribute('position'), g.getAttribute('normal')];
  for (let i = 0; i < pos.count; i += 3) {
    const [b, c] = [new Vector3().fromBufferAttribute(pos, i + 1), new Vector3().fromBufferAttribute(pos, i + 2)];
    pos.setXYZ(i + 1, c.x, c.y, c.z), pos.setXYZ(i + 2, b.x, b.y, b.z);
    for (let k = 0; k < 3; k++) nor.setXYZ(i + k, -nor.getX(i + k), -nor.getY(i + k), -nor.getZ(i + k));
  }
  return g;
}

/** A shirt and trousers on a hanger, the hook at the rim's edge. */
function outfit(): BufferGeometry[] {
  const cloth = (g: BufferGeometry): BufferGeometry => tag(g, Surface.cloth);
  const y = 3.35;
  const out = [limb([[0, y + 0.72, 0, 0.03], [0, y + 0.1, 0, 0.03]], STEEL, 4), limb([[-0.55, y - 0.08, 0, 0.045], [0, y + 0.12, 0, 0.045], [0.55, y - 0.08, 0, 0.045]], 0x8a5636, 4)];
  out.push(cloth(block(0.86, 0.95, 0.3, 0x2f7fe0, 0, y - 0.55, 0)), cloth(block(0.9, 0.16, 0.34, CREAM, 0, y - 0.5, 0)));
  for (const s of [-1, 1]) out.push(cloth(block(0.3, 0.6, 0.28, 0x2f7fe0, 0, -0.28, 0).rotateZ(s * 0.22).translate(s * 0.52, y - 0.1, 0)), cloth(block(0.38, 0.85, 0.28, NAVY_CLOTH, s * 0.21, y - 1.42, 0, 0.9)));
  return out;
}
const NAVY_CLOTH = 0x3a3f73;

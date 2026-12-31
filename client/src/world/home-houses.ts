import { Quaternion, Vector3, type BufferGeometry } from 'three';
import type { ShopParts } from '../hub/hub-shops';
import { box, disc, lathe, prism } from './landmarks/shapes';
import { block, join, limb, skin, tag, type Paint } from './loft';
import type { LookPalette } from './look';
import { PropColour } from './props/prop-shapes';
import { Surface, type SurfaceId } from './surfaces';

/** ROUGH: the two houses behind the plaza: the Spyglass House, where the sea chart is drawn, and the Music House, where the island's music plays. Front +z, ground y 0. */

const BRASS = { hi: 0xf0b843, mid: 0xd9a441, lo: 0xa8742c } as const;
const [CREAM, INK, LIT] = [0xf8efdc, 0x2b2f3a, PropColour.lamp];
const as = (s: SurfaceId, ...g: BufferGeometry[]): BufferGeometry[] => g.map((x) => tag(x, s));

/** A round-topped door with its stone surround and a brass knob, its foot at (x, y), the wall's face at z. */
function door(w: number, h: number, leaf: number, rim: number, x: number, y: number, z: number): BufferGeometry[] {
  const r = w / 2;
  return [
    ...as(Surface.rock, box(w + 0.44, h - r, 0.16, rim, x, y, z), disc(r + 0.22, 0.16, 12, rim, x, y + h - r, z)),
    ...as(Surface.wood, box(w, h - r, 0.24, leaf, x, y, z), disc(r, 0.24, 12, leaf, x, y + h - r, z)),
    disc(0.08, 0.36, 6, BRASS.hi, x + r * 0.6, y + h * 0.42, z),
  ];
}

/** A round lit window in a brass ring, facing +z. */
const porthole = (r: number, x: number, y: number, z: number): BufferGeometry[] => [
  disc(r + 0.13, 0.14, 12, BRASS.mid, x, y, z), disc(r, 0.18, 12, LIT, x, y, z), box(0.07, r * 2, 0.22, BRASS.lo, x, y - r, z), box(r * 2, 0.07, 0.22, BRASS.lo, x, y - 0.035, z),
];

/** The glass's tilt, and where its axis crosses x 0. */
const GLASS = { tilt: 0.29, y: 3.38 } as const;
/** Turns a piece built standing on y (its axis up) onto the glass's axis, `s` m along it towards the lens. */
const onGlass = (g: BufferGeometry, s = 0): BufferGeometry => g.translate(0, s - 0.45, 0).applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(-Math.cos(GLASS.tilt), Math.sin(GLASS.tilt), 0))).translate(0, GLASS.y, 0);

/** The Spyglass House: a great brass spyglass laid over a small stone room, looking out to sea; the sea chart it is for is on the board by the door. */
export function spyglassHouse(p: LookPalette): ShopParts {
  const solid: BufferGeometry[] = [];
  const trim: BufferGeometry[] = [];
  // The room under the glass: a stone foot, plaster walls, corner stones, a stone block under the eyepiece.
  solid.push(...as(Surface.rock, box(4.5, 0.3, 3.7, p.stoneDark, -0.5, 0, 0)));
  solid.push(...as(Surface.plaster, box(3.9, 2.5, 3.1, CREAM, -0.5, 0.3, 0)));
  for (const x of [-2.4, 1.4]) for (const z of [-1.5, 1.5]) for (let k = 0; k < 4; k++) solid.push(...as(Surface.rock, box(k % 2 ? 0.5 : 0.7, 0.62, k % 2 ? 0.7 : 0.5, k % 2 ? p.trim : p.trimShade, x, 0.3 + k * 0.62, z)));
  solid.push(...as(Surface.wood, box(4.4, 0.24, 3.6, p.woodDark, -0.5, 2.72, 0)));
  solid.push(...as(Surface.rock, block(0.9, 1.15, 1.7, p.trimShade, 3.2, 0.57, 0, 1.2)));
  // The barrel: a wide leather-bound tube, two brass draws, each slid out of the last.
  const tube = (r: number, from: number, to: number, colour: number, sides = 12): BufferGeometry => onGlass(prism(r, r, to - from, sides, colour, 0, 0, 0), from);
  const leather = onGlass(prism(1.42, 1.42, 3.0, 12, 0x2fa39a, 0, 0, 0), -0.1);
  solid.push(...as(Surface.cloth, leather));
  solid.push(tube(1.55, -0.45, -0.05, BRASS.hi), tube(1.55, 2.6, 2.95, BRASS.hi), tube(1.47, 1.2, 1.36, BRASS.mid));
  solid.push(tube(1.13, -2.15, -0.4, BRASS.mid), tube(1.25, -2.4, -2.1, BRASS.hi));
  solid.push(tube(0.85, -3.7, -2.3, BRASS.lo), tube(1.02, -4.05, -3.65, BRASS.hi));
  // The lens: a flared hood, blue glass deep in it, and the eyepiece's small one.
  solid.push(onGlass(lathe([[1.42, 0], [1.86, 0.85], [1.86, 1.05], [1.66, 1.05], [1.36, 0.45], [0, 0.4]], 12, BRASS.mid, 0, 0, 0, false), 2.9));
  solid.push(onGlass(lathe([[1.4, 0], [1.05, 0.16], [0.55, 0.25], [0, 0.28]], 12, 0x7fd3ea, 0, 0, 0, false), 3.36));
  solid.push(onGlass(prism(0.6, 0.6, 0.06, 10, 0x7fd3ea, 0, 0, 0), -4.08));
  // The focus wheel on its side.
  const [wx, wy, wz] = [0.62, 3.66, 1.52];
  solid.push(disc(0.4, 0.22, 10, BRASS.lo, wx, wy, wz), disc(0.16, 0.42, 8, BRASS.hi, wx, wy, wz));
  for (let k = 0; k < 8; k++) solid.push(block(0.15, 0.16, 0.22, BRASS.hi, 0, 0.44, 0).rotateZ((k / 8) * Math.PI * 2).translate(wx, wy, wz));
  // Door, step, a lit porthole.
  solid.push(...door(0.95, 1.95, 0x2f6fb0, p.trim, -1.35, 0.3, 1.55), ...as(Surface.rock, box(1.7, 0.16, 0.7, p.trim, -1.35, 0, 2.15)));
  solid.push(...porthole(0.42, 0.45, 1.6, 1.55));
  // The chart on its board: sea, four islands, the way between them.
  const board = chartBoard(p).map((g) => g.rotateX(-0.2).rotateY(-0.28).translate(2.85, 0, 1.9));
  trim.push(...board);
  // Rolled charts in a tub by the door.
  trim.push(...as(Surface.wood, prism(0.36, 0.3, 0.6, 8, p.wood, -2.85, 0, 1.75)));
  for (const [x, z, h, lean] of [[-2.95, 1.7, 1.25, 0.14], [-2.75, 1.85, 1.1, -0.12], [-2.8, 1.62, 1.4, -0.05]] as const) trim.push(prism(0.1, 0.1, h, 6, CREAM, 0, 0, 0).rotateZ(lean).translate(x, 0.12, z), prism(0.115, 0.115, 0.1, 6, 0xe5484d, 0, h * 0.62, 0).rotateZ(lean).translate(x, 0.12, z));
  return { solid: [join(solid)], trim: [join(trim)] };
}

/** The sea chart on an easel, facing +z, its foot on the ground. */
function chartBoard(p: LookPalette): BufferGeometry[] {
  const out = [...as(Surface.wood, box(2.05, 1.5, 0.1, p.woodDark, 0, 0.62, 0), ...[-0.75, 0.75].map((x) => box(0.12, 2.0, 0.12, p.wood, x, 0, -0.1)))];
  out.push(box(1.85, 1.3, 0.06, 0x3f9fd0, 0, 0.72, 0.05));
  const isle = (r: number, x: number, y: number): BufferGeometry[] => [disc(r * 1.3, 0.04, 8, 0xf7e2ae, x, y, 0.09), disc(r, 0.04, 7, 0x5db761, x, y, 0.11)];
  const spots = [[0.24, -0.58, 1.08], [0.17, -0.02, 1.32], [0.2, 0.55, 1.62], [0.15, 0.6, 0.98]] as const;
  for (const [r, x, y] of spots) out.push(...isle(r, x, y));
  for (const [a, b] of [[0, 1], [1, 2]] as const) for (const t of [0.46, 0.6, 0.74]) out.push(disc(0.045, 0.03, 6, 0xfffdf5, spots[a]![1] + (spots[b]![1] - spots[a]![1]) * t, spots[a]![2] + (spots[b]![2] - spots[a]![2]) * t, 0.1));
  return out;
}

const HORN = { hi: 0xf07a5f, lo: 0xd9604c, in: 0xf9c86a } as const;

/** The Music House: a wind-up record player to live in: the record turns on its roof, the horn sings to the plaza, piano keys lead to the door. */
export function musicHouse(p: LookPalette): ShopParts {
  const solid: BufferGeometry[] = [];
  const trim: BufferGeometry[] = [];
  const W = 4.3;
  const D = 3.3;
  // The case: a wooden box between corner posts, a moulded foot and a wide lid the record lies on.
  solid.push(...as(Surface.wood, box(W + 0.5, 0.34, D + 0.5, p.woodDark), box(W, 2.2, D, p.wood, 0, 0.34)));
  for (const x of [-W / 2, W / 2]) for (const z of [-D / 2, D / 2]) solid.push(...as(Surface.wood, prism(0.24, 0.24, 2.2, 8, p.woodDark, x, 0.34, z)));
  solid.push(...as(Surface.wood, box(W + 0.7, 0.3, D + 0.7, p.woodDark, 0, 2.54), box(W + 0.4, 0.14, D + 0.4, 0xd39a6e, 0, 2.84)));
  solid.push(box(W + 0.74, 0.08, D + 0.74, BRASS.mid, 0, 2.66));
  // The record on its plate, the arm resting on it.
  const [rx, rz, ry] = [-0.45, 0.1, 2.98];
  solid.push(prism(1.72, 1.72, 0.1, 20, BRASS.lo, rx, ry, rz), prism(1.85, 1.85, 0.12, 24, 0x2d2a45, rx, ry + 0.1, rz));
  solid.push(prism(1.45, 1.45, 0.03, 20, 0x443f66, rx, ry + 0.22, rz), prism(1.1, 1.1, 0.03, 20, 0x2d2a45, rx, ry + 0.25, rz));
  solid.push(prism(0.66, 0.66, 0.04, 14, HORN.hi, rx, ry + 0.28, rz), prism(0.09, 0.12, 0.3, 8, BRASS.hi, rx, ry + 0.3, rz));
  // The horn: from its foot at the back corner up and over, opening to the plaza like a flower.
  const paint: Paint = (_, n) => (n.y > 0.05 ? BRASS.hi : BRASS.mid);
  solid.push(prism(0.42, 0.52, 0.34, 8, BRASS.mid, 1.55, 2.98, -1.0));
  solid.push(limb([[1.55, 3.2, -1.0, 0.24], [1.62, 3.9, -1.35, 0.27], [1.45, 4.65, -1.25, 0.34], [1.05, 5.05, -0.55, 0.46]], BRASS.hi, 8));
  solid.push(...horn(paint).map((g) => g.rotateX(0.95).rotateY(-0.35).translate(1.05, 5.05, -0.55)));
  solid.push(limb([[1.55, 3.3, -0.9, 0.13], [1.2, 3.72, 0.1, 0.11], [0.35, 3.55, 0.75, 0.1]], BRASS.mid, 6), block(0.26, 0.24, 0.42, BRASS.lo, 0.3, 3.42, 0.82));
  // The crank that winds it, on the plaza side.
  solid.push(prism(0.3, 0.3, 0.14, 8, BRASS.mid).rotateZ(-Math.PI / 2).translate(W / 2, 1.5, 0.35), limb([[W / 2, 1.5, 0.35, 0.09], [W / 2 + 0.55, 1.5, 0.35, 0.09]], BRASS.hi, 6), limb([[W / 2 + 0.5, 1.5, 0.35, 0.09], [W / 2 + 0.5, 0.75, 0.75, 0.09]], BRASS.hi, 6), limb([[W / 2 + 0.4, 0.75, 0.75, 0.15], [W / 2 + 0.95, 0.75, 0.75, 0.15]], 0xe5484d, 8));
  // Door, a lit window leaded as a line of music, piano keys for a doorstep.
  solid.push(...door(0.98, 1.85, HORN.hi, p.trim, -1.05, 0.34, D / 2));
  solid.push(...as(Surface.wood, box(1.75, 1.15, 0.12, p.woodDark, 0.95, 0.95, D / 2)), box(1.55, 0.95, 0.16, LIT, 0.95, 1.05, D / 2));
  for (let k = 0; k < 5; k++) solid.push(box(1.55, 0.035, 0.2, p.woodDark, 0.95, 1.18 + k * 0.165, D / 2));
  for (const [x, y, colour] of [[0.45, 1.27, INK], [0.92, 1.43, HORN.hi], [1.36, 1.6, INK]] as const) solid.push(disc(0.12, 0.26, 8, colour, x, y, D / 2), box(0.05, 0.42, 0.24, colour, x + 0.1, y, D / 2));
  for (let k = 0; k < 5; k++) {
    solid.push(box(0.4, 0.24, 1.15, 0xfffdf5, -1.89 + k * 0.42, 0, D / 2 + 0.85));
    if (k < 4 && k !== 2) trim.push(box(0.22, 0.14, 0.7, INK, -1.68 + k * 0.42, 0.24, D / 2 + 0.62));
  }
  return { solid: [join(solid)], trim: [join(trim)] };
}

/** The horn's mouth, opening up along +y: eight petals, brass outside, coral inside, a rolled brass lip. */
function horn(paint: Paint): BufferGeometry[] {
  const n = 16;
  const ring = (r: number, y: number, wave: number, k = 1): Vector3[] => Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    const q = r * (i % 2 ? 1 : 1 - wave) * k;
    return new Vector3(Math.cos(a) * q, y + (i % 2 ? 0 : wave * 0.5), Math.sin(a) * q);
  });
  const outer = [ring(0.42, 0, 0), ring(0.62, 0.75, 0.02), ring(1.05, 1.4, 0.06), ring(1.95, 1.95, 0.14)];
  const inner = [ring(1.95, 1.96, 0.14, 0.97), ring(0.95, 1.42, 0.06), ring(0.45, 0.72, 0)];
  const flip = (g: BufferGeometry): BufferGeometry => {
    const [pos, nor] = [g.getAttribute('position'), g.getAttribute('normal')];
    for (let i = 0; i < pos.count; i += 3) {
      const [b, c] = [new Vector3().fromBufferAttribute(pos, i + 1), new Vector3().fromBufferAttribute(pos, i + 2)];
      pos.setXYZ(i + 1, c.x, c.y, c.z), pos.setXYZ(i + 2, b.x, b.y, b.z);
      for (let k = 0; k < 3; k++) nor.setXYZ(i + k, -nor.getX(i + k), -nor.getY(i + k), -nor.getZ(i + k));
    }
    return g;
  };
  const lip = ring(1.95, 1.95, 0.14);
  return [
    skin(outer, paint, 'none'), flip(skin(inner, (q) => (Math.hypot(q.x, q.z) < 0.85 ? HORN.in : Math.floor(((Math.atan2(q.z, q.x) / Math.PI + 1) * 8 + 1) / 2) % 2 ? HORN.hi : HORN.lo), 'none')),
    prism(0.42, 0.3, 0.05, 8, INK, 0, 0.74, 0),
    ...lip.map((a, i) => limb([a, lip[(i + 1) % n]!].map((q) => [q.x, q.y, q.z, 0.07] as const), BRASS.hi, 4)),
  ];
}

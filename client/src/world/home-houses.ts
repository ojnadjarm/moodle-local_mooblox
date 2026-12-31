import { Matrix4, Quaternion, Vector3, type BufferGeometry } from 'three';
import type { ShopParts } from '../hub/hub-shops';
import { BRASS, INK, LIT, nowAndThen, type Drive, type Part } from './clockwork';
import { alternate, bakeAo, box, lathe, plaque, prism, without } from './landmarks/shapes';
import { gear } from './landmarks/timekeeper';
import { block, join, limb, skin, tag, type Paint } from './loft';
import type { LookPalette } from './look';
import { Surface, type SurfaceId } from './surfaces';

/** The two houses behind the plaza: the Spyglass House, where the sea chart is drawn, and the Music House, where the island's music plays. Front +z, ground y 0. */

const CREAM = 0xf8efdc;
/** A box set against a wall behind it, or standing on the ground: no back, no underside. */
export const front = (...a: Parameters<typeof box>): BufferGeometry => without(box(...a), 0, 0, -1);
export const standing = (g: BufferGeometry): BufferGeometry => without(g, 0, -1, 0);
export const as = (s: SurfaceId, ...g: BufferGeometry[]): BufferGeometry[] => g.map((x) => tag(x, s));

/** A round-topped door with its stone surround and a brass knob, its foot at (x, y), the wall's face at z. */
export function door(w: number, h: number, leaf: number, rim: number, x: number, y: number, z: number): BufferGeometry[] {
  const r = w / 2;
  return [
    ...as(Surface.rock, front(w + 0.44, h - r, 0.16, rim, x, y, z), plaque(r + 0.22, 0.16, 12, rim, x, y + h - r, z)),
    ...as(Surface.wood, front(w, h - r, 0.24, leaf, x, y, z), plaque(r, 0.24, 12, leaf, x, y + h - r, z)),
    plaque(0.08, 0.36, 6, BRASS.hi, x + r * 0.6, y + h * 0.42, z),
  ];
}

/** A round lit window in a brass ring, facing +z. */
export const porthole = (r: number, x: number, y: number, z: number): BufferGeometry[] => [
  plaque(r + 0.13, 0.14, 12, BRASS.mid, x, y, z), plaque(r, 0.18, 12, LIT, x, y, z), front(0.07, r * 2, 0.22, BRASS.lo, x, y - r, z), front(r * 2, 0.07, 0.22, BRASS.lo, x, y - 0.035, z),
];

/** The glass's tilt, and where its axis crosses x 0. */
const GLASS = { tilt: 0.29, y: 3.38 } as const;
/** Turns a piece built standing on y (its axis up) onto the glass's axis, `s` m along it towards the lens. */
const onGlass = (g: BufferGeometry, s = 0): BufferGeometry => g.applyMatrix4(glassAxis(s));
function glassAxis(s: number): Matrix4 {
  const turn = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(-Math.cos(GLASS.tilt), Math.sin(GLASS.tilt), 0));
  return new Matrix4().makeTranslation(0, GLASS.y, 0).multiply(new Matrix4().makeRotationFromQuaternion(turn)).multiply(new Matrix4().makeTranslation(0, s - 0.45, 0));
}

/** The Spyglass House: a great brass spyglass laid over a small stone room, looking out to sea; the sea chart it is for is on the board by the door. */
export function spyglassHouse(p: LookPalette): ShopParts {
  const solid: BufferGeometry[] = [];
  const trim: BufferGeometry[] = [];
  // The room under the glass: a stone foot, plaster walls, corner stones, a stone block under the eyepiece.
  solid.push(...as(Surface.rock, standing(box(4.5, 0.3, 3.7, p.stoneDark, -0.5, 0, 0))));
  solid.push(...as(Surface.plaster, bakeAo(without(standing(box(3.9, 2.5, 3.1, CREAM, -0.5, 0.3, 0)), 0, 1, 0), 0.3, 0.9, 0.2)));
  for (const x of [-2.4, 1.4]) for (const z of [-1.5, 1.5]) for (let k = 0; k < 4; k++) solid.push(...as(Surface.rock, box(k % 2 ? 0.5 : 0.7, 0.62, k % 2 ? 0.7 : 0.5, k % 2 ? p.trim : p.trimShade, x, 0.3 + k * 0.62, z)));
  solid.push(...as(Surface.wood, box(4.4, 0.24, 3.6, p.woodDark, -0.5, 2.72, 0)));
  solid.push(...as(Surface.rock, block(0.9, 1.15, 1.7, p.trimShade, 3.2, 0.57, 0, 1.2)));
  // The barrel: a wide leather-bound tube, two brass draws, each slid out of the last.
  const tube = (r: number, from: number, to: number, colour: number, sides = 12): BufferGeometry => onGlass(prism(r, r, to - from, sides, colour, 0, 0, 0), from);
  const leather = onGlass(prism(1.42, 1.42, 3.0, 12, 0x2fa39a, 0, 0, 0, true), -0.1);
  solid.push(...as(Surface.cloth, leather));
  solid.push(tube(1.55, -0.45, -0.05, BRASS.hi), tube(1.55, 2.6, 2.95, BRASS.hi), tube(1.47, 1.2, 1.36, BRASS.mid));
  solid.push(tube(1.13, -2.15, -0.4, BRASS.mid), tube(1.25, -2.4, -2.1, BRASS.hi));
  solid.push(tube(0.85, -3.4, -2.3, BRASS.lo));
  // The lens: a flared hood, blue glass deep in it, and the eyepiece's small one.
  solid.push(onGlass(lathe([[1.42, 0], [1.86, 0.85], [1.86, 1.05], [1.66, 1.05], [1.36, 0.45], [0, 0.4]], 12, BRASS.mid, 0, 0, 0, false), 2.9));
  solid.push(onGlass(lathe([[1.4, 0], [1.05, 0.16], [0.55, 0.25], [0, 0.28]], 12, 0x7fd3ea, 0, 0, 0, false), 3.36));
  // Door, step, a lit porthole.
  solid.push(...door(0.95, 1.95, 0x2f6fb0, p.trim, -1.35, 0.3, 1.55), ...as(Surface.rock, standing(box(1.7, 0.16, 0.7, p.trim, -1.35, 0, 2.15))));
  solid.push(...porthole(0.42, 0.45, 1.6, 1.55));
  // The chart on its board: sea, four islands, the way between them.
  const board = chartBoard(p).map((g) => g.rotateX(-0.2).rotateY(-0.28).translate(2.85, 0, 1.9));
  solid.push(...board);
  // Rolled charts in a tub by the door.
  solid.push(...as(Surface.wood, standing(prism(0.36, 0.3, 0.6, 8, p.wood, -2.85, 0, 1.75))));
  for (const [x, z, h, lean] of [[-2.95, 1.7, 1.25, 0.14], [-2.75, 1.85, 1.1, -0.12], [-2.8, 1.62, 1.4, -0.05]] as const) trim.push(prism(0.1, 0.1, h, 6, CREAM, 0, 0, 0).rotateZ(lean).translate(x, 0.12, z), prism(0.115, 0.115, 0.1, 6, 0xe5484d, 0, h * 0.62, 0).rotateZ(lean).translate(x, 0.12, z));
  return { solid: [join(solid)], trim: [join(trim)] };
}

/** Where the focus wheel sits on the glass. */
const WHEEL = [0.62, 3.66, 1.52] as const;

/** The Spyglass House's moving parts: the focus wheel, and the eyepiece it draws in and out. */
export function spyglassParts(): Part[] {
  const eye = [prism(0.8, 0.8, 0.9, 12, BRASS.lo, 0, 0.35, 0, true), prism(1.02, 1.02, 0.4, 12, BRASS.hi), without(prism(0.6, 0.6, 0.06, 10, 0x7fd3ea, 0, -0.03, 0), 0, 1, 0)];
  return [
    { geometry: join(gear(8, BRASS.hi).map((g) => g.scale(0.8, 0.8, 0.9))), rest: new Matrix4().makeTranslation(...WHEEL) },
    { geometry: join(eye), rest: glassAxis(-4.05) },
  ];
}

/** Now and then someone finds the focus: the wheel turns there and back, the eyepiece with it. */
export const spyglassDrive = (): Drive => (rig, t) => {
  const n = nowAndThen(t + 9, 21, 3.2);
  const k = n % 2 < 1 ? n % 2 : 2 - (n % 2);
  rig.turn(0, 'Z', k * 2.6);
  rig.slide(1, -k * 0.3);
};

/** The sea chart on an easel, facing +z, its foot on the ground. */
function chartBoard(p: LookPalette): BufferGeometry[] {
  const out = [...as(Surface.wood, box(2.05, 1.5, 0.1, p.woodDark, 0, 0.62, 0), ...[-0.75, 0.75].map((x) => box(0.12, 2.0, 0.12, p.wood, x, 0, -0.1)))];
  out.push(front(1.85, 1.3, 0.06, 0x3f9fd0, 0, 0.72, 0.05));
  const isle = (r: number, x: number, y: number): BufferGeometry[] => [plaque(r * 1.3, 0.04, 8, 0xf7e2ae, x, y, 0.09), plaque(r, 0.04, 7, 0x5db761, x, y, 0.11)];
  const spots = [[0.24, -0.58, 1.08], [0.17, -0.02, 1.32], [0.2, 0.55, 1.62], [0.15, 0.6, 0.98]] as const;
  for (const [r, x, y] of spots) out.push(...isle(r, x, y));
  for (const [a, b] of [[0, 1], [1, 2]] as const) for (const t of [0.46, 0.6, 0.74]) out.push(plaque(0.045, 0.03, 6, 0xfffdf5, spots[a]![1] + (spots[b]![1] - spots[a]![1]) * t, spots[a]![2] + (spots[b]![2] - spots[a]![2]) * t, 0.1));
  return out;
}

const HORN = { hi: 0xf07a5f, lo: 0xd9604c, in: 0xf9c86a } as const;

/** The Music House's case, the record's axis on its lid, the crank's on its side wall. */
const [W, D] = [4.3, 3.3];
const RECORD = [-0.45, 2.98, 0.1] as const;
const CRANK = { y: 1.5, z: 0.35 } as const;

/** The Music House's moving parts: the record on its plate, and the crank. */
export function musicParts(): Part[] {
  const vinyl = 0x2d2a45;
  // The plate's rim is dotted light and dark, so that a kid below it sees it turn.
  const plate = alternate(standing(prism(1.9, 1.9, 0.12, 24, BRASS.lo)), BRASS.hi, 2);
  const record = [plate, standing(prism(1.8, 1.8, 0.1, 20, vinyl, 0, 0.12)), standing(prism(1.42, 1.42, 0.03, 16, 0x443f66, 0, 0.22)), standing(prism(1.08, 1.08, 0.03, 16, vinyl, 0, 0.25)), standing(prism(0.66, 0.66, 0.04, 12, HORN.hi, 0, 0.28)), standing(box(0.5, 0.02, 0.2, HORN.in, 0.34, 0.32, 0)), standing(prism(0.09, 0.12, 0.3, 8, BRASS.hi, 0, 0.3))];
  const crank = [limb([[0, 0, 0, 0.09], [0.55, 0, 0, 0.09]], BRASS.hi, 6), limb([[0.5, 0.05, 0, 0.09], [0.5, -0.85, 0, 0.09]], BRASS.hi, 6), limb([[0.4, -0.85, 0, 0.15], [0.95, -0.85, 0, 0.15]], 0xe5484d, 8)];
  return [
    { geometry: join(record), rest: new Matrix4().makeTranslation(...RECORD) },
    { geometry: join(crank), rest: new Matrix4().makeTranslation(W / 2, CRANK.y, CRANK.z) },
  ];
}

/** The record's pace (rad/s). */
const TURN = 1.7;

/** The record turns while there is music, and is wound up for it now and then; without music it runs down and rests. */
export function musicDrive(): Drive {
  let pace = 0;
  let angle = 0;
  let played = 0;
  return (rig, _, dt, works) => {
    pace += ((works.playing ? 1 : 0) - pace) * Math.min(1, dt * 1.2);
    angle = (angle + pace * TURN * dt) % (2 * Math.PI);
    if (works.playing) played += dt;
    rig.turn(0, 'Y', -angle);
    rig.turn(1, 'X', nowAndThen(played, 40, 5) * 3 * 2 * Math.PI - 0.5);
  };
}

/** The Music House: a wind-up record player to live in: the record turns on its roof, the horn sings to the plaza, piano keys lead to the door. */
export function musicHouse(p: LookPalette): ShopParts {
  const solid: BufferGeometry[] = [];
  const trim: BufferGeometry[] = [];
  // The case: a wooden box between corner posts, a moulded foot and a wide lid the record lies on.
  solid.push(...as(Surface.wood, standing(box(W + 0.5, 0.34, D + 0.5, p.woodDark)), bakeAo(without(standing(box(W, 2.2, D, p.wood, 0, 0.34)), 0, 1, 0), 0.34, 0.8, 0.2)));
  for (const x of [-W / 2, W / 2]) for (const z of [-D / 2, D / 2]) solid.push(...as(Surface.wood, prism(0.24, 0.24, 2.2, 8, p.woodDark, x, 0.34, z, true)));
  solid.push(...as(Surface.wood, box(W + 0.7, 0.3, D + 0.7, p.woodDark, 0, 2.54), box(W + 0.4, 0.14, D + 0.4, 0xd39a6e, 0, 2.84)));
  solid.push(box(W + 0.74, 0.08, D + 0.74, BRASS.mid, 0, 2.66));
  // The horn: from its foot at the back corner up and over, opening to the plaza like a flower.
  const paint: Paint = (_, n) => (n.y > 0.05 ? BRASS.hi : BRASS.mid);
  solid.push(prism(0.42, 0.52, 0.34, 8, BRASS.mid, 1.55, 2.98, -1.0));
  solid.push(limb([[1.55, 3.2, -1.0, 0.24], [1.55, 3.95, -1.0, 0.27], [1.42, 4.62, -0.9, 0.34], [1.05, 5.05, -0.55, 0.46]], BRASS.hi, 8));
  solid.push(...horn(paint).map((g) => g.rotateX(0.95).rotateY(-0.35).translate(1.05, 5.05, -0.55)));
  solid.push(limb([[1.55, 3.3, -0.9, 0.13], [1.2, 3.72, 0.1, 0.11], [0.35, 3.55, 0.75, 0.1]], BRASS.mid, 6), block(0.26, 0.24, 0.42, BRASS.lo, 0.3, 3.42, 0.82));
  // The boss of the crank that winds it.
  solid.push(prism(0.3, 0.3, 0.14, 8, BRASS.mid).rotateZ(-Math.PI / 2).translate(W / 2, CRANK.y, CRANK.z));
  // Door, a lit window leaded as a line of music, piano keys for a doorstep.
  solid.push(...door(0.98, 1.85, HORN.hi, p.trim, -1.05, 0.34, D / 2));
  solid.push(...as(Surface.wood, front(1.75, 1.15, 0.12, p.woodDark, 0.95, 0.95, D / 2)), front(1.55, 0.95, 0.16, LIT, 0.95, 1.05, D / 2));
  for (let k = 0; k < 5; k++) solid.push(front(1.55, 0.035, 0.2, p.woodDark, 0.95, 1.18 + k * 0.165, D / 2));
  for (const [x, y, colour] of [[0.45, 1.27, INK], [0.92, 1.43, HORN.hi], [1.36, 1.6, INK]] as const) solid.push(plaque(0.12, 0.26, 8, colour, x, y, D / 2), front(0.05, 0.42, 0.24, colour, x + 0.1, y, D / 2));
  for (let k = 0; k < 5; k++) {
    solid.push(standing(box(0.4, 0.24, 1.15, 0xfffdf5, -1.89 + k * 0.42, 0, D / 2 + 0.85)));
    if (k < 4 && k !== 2) trim.push(standing(box(0.22, 0.14, 0.7, INK, -1.68 + k * 0.42, 0.24, D / 2 + 0.62)));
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

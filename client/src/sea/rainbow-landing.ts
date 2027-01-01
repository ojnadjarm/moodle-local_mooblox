import { Color, Vector3, type BufferGeometry } from 'three';
import { RAINBOW } from '../travel/keeper';
import { WATER_Y } from '../world/dressing';
import { block, limb, skin, tag } from '../world/loft';
import { CAMPUS, type LookPalette } from '../world/look';
import { Surface } from '../world/surfaces';
import { flat } from './quay-art';
import { ARM_HALF, armAt, PORT, type Landing } from './ports';

/**
 * The rainbow's landing, the dock's left arm: a round stone landing whose floor is seven rings of glazed tile; on its outer side
 * the rings rise as seven bands, built in blocks like the quay's arches, and stop where a hop's rainbow goes on.
 * Port space: x to the right (`v`), y up, z out to sea (`u`).
 */
const Y = PORT.stageY;
export const FLOOR = Y + 0.2;
/** The rings: where the red one starts, each one's width. */
export const RING = { r0: 0.95, w: 0.36 } as const;
/** The arm's planks: a little under the stage and the landing's coping, which lie over their ends. */
const ARM_Y = Y - 0.025;
const REACH = RING.r0 + RING.w * RAINBOW.length;
/** The rainbow as half an ellipse: half its span, its height, half its depth; a block's length and how many the red band has. */
export const BOW = { a: 90, b: 30, deep: 0.72, block: 0.62, red: 12 } as const;
const STONE = [0xe6d3b2, 0xd9c3a0, 0xeedfc2] as const;
const CREAM = 0xf4e6cc;
const ROPE = 0xe3cf9a;
/** How much brighter the bands are where the sun never reaches. */
const SHADE_LIFT = 0.9;

const shade = (c: number, k: number): number => new Color(c).multiplyScalar(k).getHex();

/** Across the landing: `s` m from its middle towards the rainbow, `e` m aside. */
function spot(b: Landing, s: number, e: number, y: number): Vector3 {
  return new Vector3(b.v + b.out.v * s - b.out.u * e, y, b.u + b.out.u * s + b.out.v * e);
}

/** Where the arm's rope posts stand along it. */
export const ARM_POSTS = [0.08, 0.5, 0.94] as const;

/** A point beside the arm's middle line at `t`, `e` m to its left going out (port space). */
export function armSide(b: Landing, t: number, e: number): Vector3 {
  const mid = (k: number): Vector3 => new Vector3(armAt(b, k).v, 0, armAt(b, k).u);
  const d = mid(Math.min(1, t + 0.01)).sub(mid(Math.max(0, t - 0.01))).normalize();
  return mid(t).add(new Vector3(d.z * e, 0, -d.x * e));
}

/** Angle on the ellipse `long` m of arc up from the foot of the red edge. */
export function angleAt(long: number): number {
  let t = 0;
  for (let run = 0; run < long; t += 0.002) run += 0.002 * Math.hypot(BOW.a * Math.sin(t), BOW.b * Math.cos(t));
  return t;
}

/** A point of the rainbow: angle `t` up from its foot, `q` m in from the red edge, `e` m aside. */
export function bow(b: Landing, t: number, q: number, e: number): Vector3 {
  const [nx, ny] = [BOW.b * Math.cos(t), -BOW.a * Math.sin(t)];
  const n = Math.hypot(nx, ny);
  return spot(b, RING.r0 + BOW.a * (1 - Math.cos(t)) + (nx / n) * q, e, FLOOR + BOW.b * Math.sin(t) + (ny / n) * q);
}

/** A stone of a ring: between two radii, two angles and two heights. */
function arcStone(b: Landing, r0: number, r1: number, a0: number, a1: number, y0: number, y1: number, colour: number): BufferGeometry {
  const at = (r: number, a: number, y: number): Vector3 => new Vector3(b.v + Math.sin(a) * r, y, b.u + Math.cos(a) * r);
  const cut = (a: number): Vector3[] => [at(r0, a, y0), at(r1, a, y0), at(r1, a, y1), at(r0, a, y1)];
  return skin([cut(a0), cut((a0 + a1) / 2), cut(a1)], colour);
}

/** The glazed floor: every ring laid in tiles with a joint between them. */
function tiles(b: Landing, y: number, joint: number): BufferGeometry {
  const at = (r: number, a: number): [number, number] => [b.v + Math.sin(a) * r, b.u + Math.cos(a) * r];
  const polys = RAINBOW.flatMap((c, k) => {
    const n = 12 + k * 2;
    const [r0, r1] = [RING.r0 + k * RING.w + joint, RING.r0 + (k + 1) * RING.w - joint];
    return Array.from({ length: n }, (_, i) => {
      const [a0, a1] = [((i + (k % 2) / 2) / n) * Math.PI * 2 + joint / r1, ((i + 1 + (k % 2) / 2) / n) * Math.PI * 2 - joint / r1];
      const am = (a0 + a1) / 2;
      return { at: [at(r0, a0), at(r1, a0), at(r1, am), at(r1, a1), at(r0, a1), at(r0, am)], colour: shade(c, [1, 0.88, 1.08][(i * 5 + k) % 3]!) };
    });
  });
  return flat(y, polys);
}

/** Lifts the faces of `g` turned away from the sun, for a port facing `yaw`: glazed bands keep their colour in the shade. */
function glazed(g: BufferGeometry, yaw: number): BufferGeometry {
  const sun = new Vector3(...CAMPUS.sun.dir).normalize().applyAxisAngle(new Vector3(0, 1, 0), -yaw);
  const [n, col] = [g.getAttribute('normal'), g.getAttribute('color')];
  for (let i = 0; i < col.count; i++) {
    const k = 1 + SHADE_LIFT * Math.min(1, Math.max(0, 0.35 - (n.getX(i) * sun.x + n.getY(i) * sun.y + n.getZ(i) * sun.z)) / 0.6);
    col.setXYZ(i, col.getX(i) * k, col.getY(i) * k, col.getZ(i) * k);
  }
  return g;
}

/** The landing `b` and its arm, in port space, for a port facing `yaw`. */
export function rainbowLanding(b: Landing, p: LookPalette, yaw: number): { solid: BufferGeometry[]; trim: BufferGeometry[] } {
  const solid: BufferGeometry[] = [];
  const trim: BufferGeometry[] = [];
  const rock = (g: BufferGeometry): BufferGeometry => tag(g, Surface.rock);
  const wood = (g: BufferGeometry): BufferGeometry => tag(g, Surface.wood);
  const turn = Math.PI * 2;
  // The drum: big blocks out of the water, a cream coping, one step up to the floor.
  for (let k = 0; k < 12; k++) solid.push(rock(arcStone(b, b.r - 1.4, b.r - 0.05 + (k % 2) * 0.1, (k / 12) * turn, ((k + 0.97) / 12) * turn, WATER_Y - 0.8, Y - 0.26, STONE[(k * 5) % 3]!)));
  for (let k = 0; k < 20; k++) solid.push(rock(arcStone(b, REACH - 0.1, b.r + 0.18, (k / 20) * turn, ((k + 0.96) / 20) * turn, Y - 0.26, Y, k % 3 ? CREAM : 0xe9d8b8)));
  solid.push(rock(limb([[b.v, Y - 0.3, b.u, REACH + 0.14], [b.v, FLOOR, b.u, REACH + 0.14]], CREAM, 28)));
  trim.push(tag(tiles(b, FLOOR + 0.012, 0.018), Surface.plain));
  // Where a kid lands: a small sun, as the compass rose marks the step off the boat.
  const ray = (a: number, r: number): [number, number] => [b.v + Math.sin(a) * r, b.u + Math.cos(a) * r];
  trim.push(tag(flat(FLOOR + 0.02, Array.from({ length: 8 }, (_, k) => {
    const a = (k / 8) * turn;
    return [{ at: [[b.v, b.u] as [number, number], ray(a - turn / 16, 0.42), ray(a, 0.8)], colour: 0xf6c445 }, { at: [[b.v, b.u] as [number, number], ray(a, 0.8), ray(a + turn / 16, 0.42)], colour: 0xe59a2c }];
  }).flat()), Surface.plain));

  // The seven bands, a block shorter each, and the stone shoe they stand in.
  RAINBOW.forEach((c, k) => {
    for (let i = 0; i < BOW.red - k; i++) {
      const [t0, t1] = [angleAt(i * BOW.block), angleAt((i + 1) * BOW.block)];
      const deep = BOW.deep - ((i + k) % 2) * 0.05;
      const cut = (t: number): Vector3[] => [[0.012, -deep], [RING.w - 0.012, -deep], [RING.w - 0.012, deep], [0.012, deep]].map(([q, e]) => bow(b, t, k * RING.w + q!, e!));
      const tone = [1, 0.9, 1.07][(i * 2 + k) % 3]!;
      solid.push(tag(glazed(skin([cut(t0), cut(t1)], shade(c, tone)), yaw), Surface.plaster));
    }
  });
  // Cream kerbs either side of the red band's back: the way down for whoever comes in by rainbow.
  for (const e of [-1, 1]) for (let i = 0; i < BOW.red; i++) {
    const [t0, t1] = [angleAt(i * BOW.block), angleAt((i + 1) * BOW.block)];
    const cut = (t: number): Vector3[] => [[-0.13, e * (BOW.deep - 0.1)], [0.1, e * (BOW.deep - 0.1)], [0.1, e * (BOW.deep + 0.06)], [-0.13, e * (BOW.deep + 0.06)]].map(([q, s]) => bow(b, t, q!, s!));
    solid.push(rock(skin([cut(t0), cut(t1)], i % 3 ? CREAM : 0xe9d8b8)));
  }
  const long = REACH - RING.r0;
  const along = Math.atan2(-b.out.u, b.out.v);
  for (const e of [-1, 1]) for (let i = 0; i < 3; i++) {
    const q = spot(b, RING.r0 + (long * (i + 0.5)) / 3, e * (BOW.deep + 0.14), 0);
    solid.push(rock(block(long / 3 - 0.04, 0.42, i % 2 ? 0.325 : 0.34, i % 2 ? STONE[1]! : CREAM, 0, FLOOR + 0.2, 0, 1.15).rotateY(along).translate(q.x, 0, q.z)));
  }
  for (const [s, high, wide] of [[REACH + 0.2, 1.75, 0.5], [REACH + 0.55, 0.95, 0.5]] as const) {
    const q = spot(b, s, 0, 0);
    solid.push(rock(block(wide, high, BOW.deep * 2 + 0.3, s > REACH + 0.4 ? STONE[1]! : CREAM, 0, Y + high / 2, 0, 1.12).rotateY(along).translate(q.x, 0, q.z)));
  }
  // The keeper's own step.
  solid.push(rock(limb([[b.keeper.v, FLOOR, b.keeper.u, 0.66], [b.keeper.v, FLOOR + 0.14, b.keeper.u, 0.6]], CREAM, 8)));

  // The arm: planks fanned round the bend from the boat's landing, a rope either side.
  const aside = (t: number, e: number): Vector3 => armSide(b, t, e);
  const n = Math.round(aside(0, 0).distanceTo(aside(1, 0)) / 0.44);
  const half = ARM_HALF;
  const cut = (t: number, y0: number, y1: number, e: number): Vector3[] => [[-e, y0], [e, y0], [e, y1], [-e, y1]].map(([s, y]) => aside(t, s!).setY(y!));
  for (let k = 0; k < n; k++) {
    const tone = [p.wood, 0xc99a62, p.wood, 0xa8743f][(k * 7) % 4]!;
    solid.push(wood(skin([cut((k + 0.06) / n, ARM_Y - 0.2, ARM_Y, half), cut((k + 0.94) / n, ARM_Y - 0.2, ARM_Y, half)], tone)));
    solid.push(wood(skin([cut(k / n, ARM_Y - 0.3, ARM_Y - 0.12, half - 0.12), cut((k + 1) / n, ARM_Y - 0.3, ARM_Y - 0.12, half - 0.12)], p.woodDark)));
  }
  const post = (q: Vector3, up: number, foot = WATER_Y - 1.2): void => {
    solid.push(wood(limb([[q.x, foot, q.z, 0.25], [q.x, up, q.z, 0.19]], p.woodDark, 6)));
    trim.push(tag(limb([[q.x, up, q.z, 0.24], [q.x, up + 0.09, q.z, 0.24], [q.x, up + 0.2, q.z, 0.05]], p.trim, 6), Surface.plain));
  };
  const rope = (a: Vector3, c: Vector3): void => {
    for (const up of [0.45, 0.85]) trim.push(limb([0, 0.33, 0.67, 1].map((t) => [a.x + (c.x - a.x) * t, Y + up - 0.14 * Math.sin(Math.PI * t), a.z + (c.z - a.z) * t, 0.045] as const), ROPE, 3));
  };
  const rail = (at: Vector3[]): void => at.forEach((q, i) => (post(q, Y + 1), i && rope(at[i - 1]!, q)));
  for (const s of [-1, 1]) rail(ARM_POSTS.map((t) => aside(t, s * (half - 0.02))));
  const rim = (a: number): Vector3 => new Vector3(b.v + Math.sin(a) * (b.r - 0.05), 0, b.u + Math.cos(a) * (b.r - 0.05));
  for (const [a0, a1, m] of b.rails) rail(Array.from({ length: m + 1 }, (_, i) => rim(a0 + ((a1 - a0) * i) / m)));
  return { solid, trim };
}

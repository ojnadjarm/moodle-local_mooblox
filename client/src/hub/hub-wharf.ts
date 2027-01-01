import { BufferAttribute, IcosahedronGeometry, SphereGeometry, type BufferGeometry } from 'three';
import { WHARF } from '../sea/ports';
import { WATER_Y } from '../world/dressing';
import { INK, LIT } from '../world/clockwork';
import { as, door, porthole, standing } from '../world/home-houses';
import { box, card, cone, facet, plaque, prism, without } from '../world/landmarks/shapes';
import { block, limb, loft, plate, tag, type Paint } from '../world/loft';
import type { LookPalette } from '../world/look';
import { PropColour } from '../world/props/prop-shapes';
import { Surface } from '../world/surfaces';
import type { ShopParts } from './hub-shops';

/** The fishing wharf and the angler fish that is its hut: a fishing place, its open mouth the counter, its lure the lamp over the rail. */

type P3 = readonly [number, number, number];

const ROPE = 0xe3cf9a;
const [DEEP, DEEP_HI, DEEP_LO, BELLY, LIP, THROAT] = [0x3f78cc, 0x5a95e4, 0x2f5aa4, 0xdbe5ef, 0x86b4ee, 0x5a2236];
const [FIN, FIN_LO, IVORY] = [0x35b3b0, 0x248a8c, 0xfdf6e6];

/** The deck's height at `u` metres out: down a ramp from the shore, then level. */
export const wharfY = (u: number): number => (u >= WHARF.ramp ? WHARF.y : WHARF.y * Math.max(0, (u - WHARF.from) / (WHARF.ramp - WHARF.from)));

/** Where the rail's posts stand along the wharf's right side. */
const POSTS = [-7.2, -2.6, 2.6, 7.7, 12.8, 17.9, 22.6];
const RAIL = 0.92;
/** How high what stops a kid at the ropes stands: over a jump. */
const FENCE = 1.7;

/** Where the pier's rails turn, from the shore: round the end to the hut, and from the shore to the hut's near side. */
const [RIGHT, LEFT] = [WHARF.v + WHARF.half - 0.12, WHARF.v - WHARF.half + 0.12];
const [WIDE_R, WIDE_L] = [WHARF.v + WHARF.end.half - 0.14, WHARF.v - WHARF.end.half + 0.14];
const RAILS: readonly (readonly (readonly [number, number])[])[] = (({ v, half, to, end, hut }) => [
  [...POSTS.map((z) => [RIGHT, z] as const), [WIDE_R, end.from + 0.2], [WIDE_R, to - 0.2], [WIDE_L, to - 0.2], [WIDE_L, end.from + 0.2], [LEFT, 22.6], [LEFT, 17.9], [LEFT, 12.8], [LEFT, hut.u + hut.half + 0.2], [v - half - 0.2, hut.u + hut.half - 0.2], [hut.back + 0.2, hut.u + hut.half - 0.2], [hut.back + 0.2, hut.u + 2.75]],
  [[LEFT, -7.2], [LEFT, -2.6], [v - half - 0.2, hut.u - hut.half + 0.2], [hut.back + 0.2, hut.u - hut.half + 0.2], [hut.back + 0.2, hut.u - 2.75]],
])(WHARF);

/** The wharf in the port's frame (x is `v`, z is `u`): planks on beams and piles, a rope rail, and at its end what fishing takes. `guards` is what stops a kid at the ropes. */
export function wharfParts(p: LookPalette): ShopParts & { readonly guards: BufferGeometry[] } {
  const solid: BufferGeometry[] = [];
  const trim: BufferGeometry[] = [];
  const guards: BufferGeometry[] = [];
  const tones = [p.wood, 0xc99a62, p.wood, 0xa8743f, 0xc18a52];
  let row = 0;
  const planks = (z0: number, z1: number, x0: number, x1: number, y: (z: number) => number = () => WHARF.y, uneven = 0.05): void => {
    const n = Math.round((z1 - z0) / 0.86);
    const d = (z1 - z0) / n;
    const tilt = Math.atan2(y(z0) - y(z1), z1 - z0);
    for (let k = 0; k < n; k++) {
      const z = z0 + d * (k + 0.5);
      const [tone, jut] = [tones[(row * 7 + (row % 3)) % 5]!, ((row * 5) % 4) * uneven];
      row++;
      solid.push(tag(without(block(x1 - x0 + jut, 0.16, d - 0.06, (_, m) => (m.y < 0.5 ? p.woodDark : tone), 0, -0.08, 0), 0, -1, 0).rotateX(tilt).translate((x0 + x1) / 2, y(z), z), Surface.wood));
    }
    // One floor right under the planks, and a hair over them what the feet stand on, so that nothing meets a gap.
    guards.push(box(x1 - x0, 0.1, Math.hypot(z1 - z0, y(z1) - y(z0)), 0, 0, -0.094, 0).rotateX(tilt).translate((x0 + x1) / 2, (y(z0) + y(z1)) / 2, (z0 + z1) / 2));
    solid.push(tag(block(x1 - x0 - 0.1, 0.12, Math.hypot(z1 - z0, y(z1) - y(z0)), p.woodDark, 0, -0.14, 0).rotateX(tilt).translate((x0 + x1) / 2, (y(z0) + y(z1)) / 2, (z0 + z1) / 2), Surface.wood));
  };
  const { v, half, from, ramp, to, end, hut, y } = WHARF;
  planks(from, ramp, v - half, v + half, wharfY);
  planks(ramp, end.from, v - half, v + half);
  planks(end.from, to, v - end.half, v + end.half);
  planks(hut.u - hut.half, hut.u + hut.half, hut.back, v - half - 0.085, undefined, 0);
  const pile = (x: number, z: number, up: number, r = 0.24, y = wharfY(z)): void => {
    solid.push(tag(limb([[x, WATER_Y - 1.2, z, r + 0.05], [x, y + up, z, r - 0.03]], (q) => (q.y < WATER_Y + 1.2 ? 0x5d4a3a : p.woodDark), 6), Surface.wood));
    if (up > 0) trim.push(tag(without(cone(r + 0.04, 0.24, 6, p.trim, x, y + up, z), 0, -1, 0), Surface.plain));
  };
  const rail = (at: readonly (readonly [number, number])[]): void => at.forEach(([x, z], k) => {
    pile(x, z, 1.08);
    const b = at[k - 1];
    if (!b) return;
    const q = (t: number): [number, number, number, number] => [b[0] + (x - b[0]) * t, wharfY(b[1]) + (wharfY(z) - wharfY(b[1])) * t + RAIL - 0.2 * Math.sin(Math.PI * t), b[1] + (z - b[1]) * t, 0.06];
    trim.push(limb([q(0), q(0.3), q(0.7), q(1)], ROPE, 3));
    guards.push(box(0.12, FENCE + Math.max(wharfY(z), wharfY(b[1])) - y, Math.hypot(x - b[0], z - b[1]), 0, 0, 0, 0).rotateY(Math.atan2(x - b[0], z - b[1])).translate((x + b[0]) / 2, y, (z + b[1]) / 2));
  });
  RAILS.forEach(rail);
  for (const [x, z] of [[-29.4, 1.6], [-29.4, 6.4], [hut.back + 0.3, 1.6], [hut.back + 0.3, 6.4]] as const) pile(x, z, -0.2);
  // Beams along both edges, where the boat's kid sees them.
  for (const x of [LEFT - 0.05, RIGHT + 0.05]) solid.push(tag(block(0.18, 0.28, end.from - ramp, p.woodDark, x, y - 0.33, (end.from + ramp) / 2), Surface.wood));

  // The end: a rack of rods, a bucket with the day's catch, a tub to sit on, and a rule on the rail to measure a fish by.
  const e: BufferGeometry[] = [];
  const [ex, ez] = [WIDE_L + 0.35, 25.4];
  for (const z of [-1, 1]) e.push(...as(Surface.wood, limb([[ex, y, ez + z, 0.09], [ex, y + 1.5, ez + z, 0.08]], p.woodDark, 5)));
  for (const h of [0.5, 1.35]) e.push(...as(Surface.wood, block(0.24, 0.12, 2.3, p.wood, ex, y + h, ez)));
  [PropColour.coral, PropColour.sun, FIN].forEach((colour, k) => {
    const z = ez - 0.65 + k * 0.65;
    e.push(limb([[ex + 0.42, y + 0.02, z, 0.06], [ex + 0.2, y + 0.9, z, 0.055]], INK, 5), limb([[ex + 0.2, y + 0.9, z, 0.045], [ex - 0.32, y + 3.1 + k * 0.15, z, 0.02]], colour, 5), prism(0.13, 0.13, 0.1, 7, IVORY).rotateZ(Math.PI / 2).translate(ex + 0.42, y + 0.75, z));
  });
  const [bx, bz] = [WIDE_R - 0.75, 24.1];
  e.push(prism(0.42, 0.32, 0.62, 9, 0x8fa6b8, bx, y, bz), prism(0.45, 0.45, 0.07, 9, 0x6f8798, bx, y + 0.56, bz), prism(0.36, 0.36, 0.03, 9, 0x4f9fd8, bx, y + 0.61, bz));
  for (const [a, colour] of [[0.3, PropColour.coral], [2.3, PropColour.sun], [4.4, DEEP_HI]] as const) {
    const [fx, fz] = [bx + Math.sin(a) * 0.16, bz + Math.cos(a) * 0.16];
    e.push(limb([[fx, y + 0.55, fz, 0.13, 0.6], [fx + Math.sin(a) * 0.12, y + 0.92, fz + Math.cos(a) * 0.12, 0.05]], colour, 5), plate([[fx + Math.sin(a) * 0.1, y + 0.86, fz + Math.cos(a) * 0.1], [fx + Math.sin(a) * 0.2 - 0.17, y + 1.2, fz + Math.cos(a) * 0.2], [fx + Math.sin(a) * 0.2 + 0.17, y + 1.2, fz + Math.cos(a) * 0.2]], 0.05, colour));
  }
  e.push(...as(Surface.wood, prism(0.5, 0.42, 0.62, 9, p.wood, WIDE_L + 0.8, y, 27.3)), prism(0.52, 0.52, 0.08, 9, PropColour.coral, WIDE_L + 0.8, y + 0.62, 27.3), prism(0.475, 0.455, 0.08, 9, 0x7f93a8, WIDE_L + 0.8, y + 0.24, 27.3, true));
  // The rule: a white board under the seaward rope, a mark at every step, its fish at the zero.
  const rule = [block(3.2, 0.34, 0.08, IVORY, 0, 0, 0), ...Array.from({ length: 9 }, (_, k) => block(0.05, k % 2 ? 0.14 : 0.24, 0.12, k % 2 ? INK : PropColour.coral, -1.2 + k * 0.33, k % 2 ? 0.08 : 0.04, 0))];
  e.push(...rule.map((g) => g.translate(v, y + 0.64, to - 0.3)));
  solid.push(...e);
  return { solid: plain(solid), trim: plain(trim), guards };
}

/** The wharf from far: its floor in four pieces, its piles and its ropes. */
export function wharfFar(p: LookPalette): BufferGeometry[] {
  const { v, half, from, ramp, to, end, hut, y } = WHARF;
  const out: BufferGeometry[] = [];
  const floor = (z0: number, z1: number, x0: number, x1: number, rise = 0): void => {
    const d = Math.hypot(z1 - z0, rise);
    out.push(...as(Surface.wood, block(x1 - x0, 0.2, d, (_, n) => (n.y > 0.5 ? 0xbd8850 : p.woodDark), 0, -0.1, 0).rotateX(Math.atan2(rise, z1 - z0)).translate((x0 + x1) / 2, y + rise / 2, (z0 + z1) / 2)));
  };
  floor(from, ramp, v - half, v + half, -y), floor(ramp, end.from, v - half, v + half), floor(end.from, to, v - end.half, v + end.half), floor(hut.u - hut.half, hut.u + hut.half, hut.back, v - half);
  for (const line of RAILS) line.forEach(([x, z], k) => {
    out.push(...as(Surface.wood, prism(0.21, 0.29, 1.08 + wharfY(z) - WATER_Y + 1.2, 4, p.woodDark, x, WATER_Y - 1.2, z)));
    const b = line[k - 1];
    if (b) out.push(limb([[b[0], wharfY(b[1]) + RAIL, b[1], 0.06], [x, wharfY(z) + RAIL, z, 0.06]], ROPE, 3));
  });
  [PropColour.coral, PropColour.sun, FIN].forEach((colour, k) => out.push(limb([[WIDE_L + 0.55, y + 0.9, 24.75 + k * 0.65, 0.05], [WIDE_L + 0.03, y + 3.1 + k * 0.15, 24.75 + k * 0.65, 0.03]], colour, 3)));
  return plain(out);
}

const plain = (g: BufferGeometry[]): BufferGeometry[] => g.map((x) => (x.getAttribute('surface') ? x : tag(x, Surface.metal)));

/** The tip of the angler's rod, and how far under it its lure hangs. */
const TIP: P3 = [0, 7.0, 5.7];
const HANG = 1.35;

/** What closes its mouth to a kid and the camera over the counter: size and middle, in the fish's frame. */
export const MOUTH_GUARD = { size: [5.0, 2.5, 2.3], at: [0, 2.35, 2.05] } as const;

/** The angler fish in its own frame (front +z, the deck at y 0): a kid's hatch in its mouth, a door in its side, its body out over the water. `lure` sways in the wind. */
export function anglerHut(p: LookPalette): ShopParts & { readonly lure: BufferGeometry[] } {
  const solid: BufferGeometry[] = [];
  const trim: BufferGeometry[] = [];
  const hide: Paint = (q, m) => (m.y < -0.35 ? BELLY : m.y > 0.55 ? DEEP : q.y < 1.3 ? BELLY : Math.floor((q.z + 9) / 0.9) % 2 ? DEEP_LO : DEEP);
  solid.push(loft([
    { z: -5.4, y: 2.75, w: 0.32, h: 0.6 }, { z: -4.5, y: 2.65, w: 0.85, h: 1.1 }, { z: -3.6, y: 2.6, w: 1.5, h: 1.6 }, { z: -2.7, y: 2.6, w: 2.05, h: 1.98 },
    { z: -1.8, y: 2.62, w: 2.45, h: 2.26 }, { z: -0.9, y: 2.66, w: 2.75, h: 2.45 }, { z: 0.8, y: 2.72, w: 3.0, h: 2.58 },
  ], (q, m) => (m.z > 0.9 ? THROAT : hide(q, m))));
  // The upper jaw over the counter, the lower one under it, the cheeks between.
  solid.push(loft([{ z: 0.6, y: 4.35, w: 2.96, h: 1.0 }, { z: 2.0, y: 4.3, w: 2.72, h: 0.85 }, { z: 3.05, y: 4.12, w: 2.1, h: 0.5 }], (_, m) => (m.y < -0.5 ? 0x7a2f4a : m.y > 0.6 ? DEEP_HI : DEEP)));
  solid.push(loft([{ z: 0.6, y: 0.6, w: 2.98, h: 0.56 }, { z: 2.3, y: 0.64, w: 2.78, h: 0.5 }, { z: 3.25, y: 0.7, w: 2.2, h: 0.38 }], (_, m) => (m.y > 0.6 ? THROAT : BELLY)));
  for (const s of [-1, 1]) solid.push(plate([[s * 2.86, 0.8, 0.65], [s * 2.86, 4.0, 0.65], [s * 2.6, 3.9, 1.75], [s * 2.5, 2.4, 1.3], [s * 2.62, 0.9, 1.85]], 0.34, DEEP_LO));
  solid.push(limb([[-2.72, 3.55, 1.4, 0.17], [-2.3, 3.5, 2.75, 0.17], [-1.3, 3.55, 3.22, 0.17], [1.3, 3.55, 3.22, 0.17], [2.3, 3.5, 2.75, 0.17], [2.72, 3.55, 1.4, 0.17]], LIP, 5));
  solid.push(limb([[-2.75, 1.02, 1.6, 0.16], [-2.35, 1.0, 2.85, 0.16], [-1.4, 1.0, 3.32, 0.16], [1.4, 1.0, 3.32, 0.16], [2.35, 1.0, 2.85, 0.16], [2.75, 1.02, 1.6, 0.16]], LIP, 5));
  for (let k = 0; k < 7; k++) {
    const x = -2.1 + k * 0.7;
    solid.push(cone(0.2, k % 3 ? 0.5 : 0.78, 4, IVORY).rotateX(Math.PI).translate(x, 3.5, Math.abs(x) > 1.6 ? 2.75 : 3.1));
  }
  for (const s of [-1, 1]) for (const [x, z, h] of [[1.35, 3.24, 0.4], [1.95, 3.0, 0.62], [2.45, 2.45, 0.42]] as const) solid.push(cone(0.19, h, 4, IVORY, s * x, 1.08, z));
  // The counter: a plank on the tongue, the catch on ice, scales to weigh it; a lit store down the throat.
  solid.push(...as(Surface.wood, block(4.7, 0.12, 1.5, p.wood, 0, 1.22, 1.95)), block(2.5, 0.16, 0.95, 0xd8f1fb, -0.75, 1.36, 2.05, 0.92));
  [PropColour.coral, PropColour.sun, 0x7fc8e8, FIN].forEach((colour, k) => trim.push(...catchOf(colour).map((g) => g.rotateY(k % 2 ? 0.25 : -0.2).translate(-1.65 + k * 0.6, 1.53, 2.05))));
  trim.push(prism(0.3, 0.36, 0.16, 8, PropColour.coral, 1.35, 1.28, 2.05), limb([[1.35, 1.44, 2.05, 0.06], [1.35, 1.85, 2.05, 0.06]], INK, 5), prism(0.42, 0.26, 0.12, 9, 0xe9eef2, 1.35, 1.85, 2.05), plaque(0.17, 0.1, 9, IVORY, 1.35, 1.46, 2.32));
  trim.push(...as(Surface.wood, block(3.5, 1.7, 0.16, p.woodDark, 0, 2.3, 0.84)), block(3.2, 1.4, 0.16, LIT, 0, 2.3, 0.9), ...as(Surface.wood, block(3.3, 0.09, 0.34, p.wood, 0, 2.25, 1.05)));
  [[-1.2, FIN], [-0.8, PropColour.coral], [0.1, PropColour.sun], [0.9, FIN], [1.28, 0x2f7fe0]].forEach(([x, colour]) => trim.push(prism(0.15, 0.15, 0.3, 5, colour!, x!, 2.3, 1.05), prism(0.1, 0.1, 0.08, 4, IVORY, x!, 2.6, 1.05)));
  // Eyes that look down at who comes, under heavy lids.
  for (const s of [-1, 1]) {
    solid.push(facet(new SphereGeometry(0.82, 9, 7), IVORY, s * 2.15, 5.0, 1.55), facet(new SphereGeometry(0.88, 9, 4, 0, Math.PI * 2, 0, Math.PI * 0.42).rotateX(-0.35).rotateZ(-s * 0.2), DEEP_LO, s * 2.15, 5.02, 1.55));
    trim.push(facet(new SphereGeometry(0.43, 7, 5), INK, s * 2.3, 4.93, 2.05), facet(new IcosahedronGeometry(0.11, 0), 0xffffff, s * 2.3 + 0.17, 5.14, 2.42));
  }
  // Gills, and the fins: one along the back, a pair at the sides, the tail over the water.
  for (const s of [-1, 1]) for (const k of [0, 1]) trim.push(block(0.12, 1.5 - k * 0.3, 0.13, DEEP_HI, 0, 0, 0).rotateX(0.16).translate(s * (2.95 - k * 0.06), 3.05, 0.32 - k * 0.36));
  const fin = (at: readonly P3[], colour: number, d = 0.2): void => void solid.push(plate(at, d, colour));
  fin([[0, 4.9, -0.6], [0, 6.5, -1.5], [0, 4.75, -1.7]], FIN), fin([[0, 4.8, -1.6], [0, 6.2, -2.6], [0, 4.4, -2.7]], FIN_LO), fin([[0, 4.5, -2.6], [0, 5.6, -3.5], [0, 4.0, -3.7]], FIN);
  fin([[0, 2.7, -4.9], [0, 5.5, -7.3], [0, 3.7, -6.7]], FIN), fin([[0, 2.7, -4.9], [0, 3.7, -6.7], [0, 2.0, -6.7]], FIN_LO), fin([[0, 2.7, -4.9], [0, 2.0, -6.7], [0, 0.5, -7.1]], FIN);
  for (const s of [-1, 1]) fin([[s * 2.1, 2.1, -2.5], [s * 4.0, 3.1, -4.0], [s * 3.6, 2.0, -4.1]], FIN, 0.18), fin([[s * 2.1, 2.1, -2.5], [s * 3.6, 2.0, -4.1], [s * 2.9, 1.0, -3.9]], FIN_LO, 0.18);
  // What holds its body up behind the deck.
  for (const x of [-1.1, 1.1]) solid.push(tag(limb([[x * 1.25, WATER_Y - WHARF.y - 1.2, -3.4, 0.28], [x, 1.35, -3.4, 0.22]], p.woodDark, 6), Surface.wood));
  solid.push(...as(Surface.wood, block(3.0, 0.26, 0.3, p.woodDark, 0, 0.6, -3.4)));
  // The keeper's door on the seaward side; a lit porthole and the net that dries on the shore side.
  const seaward = (g: BufferGeometry[]): BufferGeometry[] => g.map((x) => x.rotateY(-Math.PI / 2));
  solid.push(...seaward([...as(Surface.wood, standing(box(1.75, 2.55, 0.9, p.woodDark, -0.55, 0, 2.6))), ...door(1.05, 2.05, FIN_LO, p.trim, -0.55, 0, 3.06)]));
  solid.push(...seaward(as(Surface.roof, block(2.1, 0.14, 1.2, PropColour.coral, -0.55, 2.62, 2.72))));
  trim.push(...[porthole(0.5, 0.85, 2.7, 2.8)].flat().map((g) => g.rotateY(Math.PI / 2)));
  const net: BufferGeometry[] = [];
  for (const z of [-1.15, 1.15]) net.push(...as(Surface.wood, limb([[0, 0, z, 0.09], [0, 2.2, z, 0.08]], p.woodDark, 5)));
  net.push(...as(Surface.wood, limb([[0, 2.1, -1.35, 0.06], [0, 2.1, 1.35, 0.06]], p.wood, 5)));
  for (let k = 0; k < 7; k++) {
    const z = -1.05 + k * 0.35;
    for (const s of [-1, 1]) {
      const run = Math.min(1.45, s > 0 ? 1.05 - z : z + 1.05);
      if (run > 0.2) net.push(limb([[0, 2.08, z, 0.028], [0.12, 2.08 - run, z + s * run, 0.028]], ROPE, 3));
    }
  }
  for (let k = 0; k < 4; k++) net.push(facet(new IcosahedronGeometry(0.13, 0), k % 2 ? IVORY : PropColour.coral, 0.02, 2.02, -0.85 + k * 0.57));
  solid.push(...net.map((g) => g.translate(4.35, 0, -0.35)));
  // The crate the fisher sits on (`people/rounds.ts`).
  solid.push(...as(Surface.wood, standing(box(0.8, 0.4, 0.7, p.wood, 3.95, 0, 1.7)), ...[-0.22, 0.22].map((z) => box(0.9, 0.1, 0.3, p.woodDark, 3.95, 0.4, 1.7 + z))));
  // The rod out of its brow, and the lure on it: the lamp over the wharf.
  solid.push(limb([[0, 5.0, 1.3, 0.26], [0, 6.7, 2.0, 0.19], [0, 7.7, 3.5, 0.14], [0, 7.75, 4.9, 0.1], [...TIP, 0.07]], DEEP_LO, 6));
  const [x, y, z] = TIP;
  const lure = [limb([[x, y + 0.02, z, 0.04], [x, y - HANG + 0.5, z, 0.04]], ROPE, 4), prism(0.1, 0.34, 0.24, 7, FIN, x, y - HANG + 0.4, z), facet(new SphereGeometry(0.52, 10, 7), LIT, x, y - HANG, z), ...[0, 1, 2].map((k) => plate([[0, -0.4, 0], [0.13, -0.62, 0], [0, -1.02, 0], [-0.13, -0.62, 0]], 0.05, k ? FIN_LO : FIN).rotateX(0.35).rotateY((k * Math.PI * 2) / 3).translate(x, y - HANG, z))];
  return { solid: plain(solid), trim: plain(trim), lure: plain(lure).map((g) => swing(g, y, 1.5)) };
}

/** The angler from far; `lure` sways as the near one does. */
export function anglerFar(p: LookPalette): { readonly body: BufferGeometry[]; readonly lure: BufferGeometry[] } {
  const body = [loft([{ z: -5.4, y: 2.75, w: 0.32, h: 0.6 }, { z: -3.6, y: 2.6, w: 1.5, h: 1.6 }, { z: -1.8, y: 2.62, w: 2.45, h: 2.26 }, { z: 0.8, y: 2.72, w: 3.0, h: 2.58 }], (_, m) => (m.z > 0.9 ? THROAT : m.y < -0.35 ? BELLY : DEEP))];
  body.push(loft([{ z: 0.6, y: 4.35, w: 2.96, h: 1.0 }, { z: 3.05, y: 4.12, w: 2.2, h: 0.55 }], (_, m) => (m.y > 0.6 ? DEEP_HI : DEEP)), loft([{ z: 0.6, y: 0.6, w: 2.98, h: 0.56 }, { z: 3.25, y: 0.7, w: 2.3, h: 0.4 }], (_, m) => (m.y > 0.6 ? THROAT : BELLY)));
  body.push(block(4.7, 0.12, 1.5, p.wood, 0, 1.22, 1.95), card(3.2, 1.4, LIT, 0, 2.3, 0.95));
  for (let k = 0; k < 7; k++) body.push(cone(0.2, k % 3 ? 0.5 : 0.78, 3, IVORY).rotateX(Math.PI).translate(-2.1 + k * 0.7, 3.5, Math.abs(k - 3) > 2 ? 2.75 : 3.1));
  for (const s of [-1, 1]) {
    body.push(facet(new SphereGeometry(0.82, 7, 5), IVORY, s * 2.15, 5.0, 1.55), facet(new SphereGeometry(0.9, 7, 2, 0, Math.PI * 2, 0, Math.PI * 0.42).rotateX(-0.35).rotateZ(-s * 0.2), DEEP_LO, s * 2.15, 5.02, 1.55), facet(new IcosahedronGeometry(0.43, 0), INK, s * 2.3, 4.93, 2.05));
    body.push(plate([[s * 2.1, 2.1, -2.5], [s * 4.0, 3.1, -4.0], [s * 2.9, 1.0, -3.9]], 0.18, FIN), ...as(Surface.wood, limb([[s * 1.375, WATER_Y - WHARF.y - 1.2, -3.4, 0.28], [s * 1.1, 1.35, -3.4, 0.22]], p.woodDark, 4)));
    body.push(...as(Surface.wood, limb([[4.35, 0, -0.35 + s * 1.15, 0.09], [4.35, 2.2, -0.35 + s * 1.15, 0.08]], p.woodDark, 3)));
  }
  body.push(plate([[0, 4.9, -0.6], [0, 6.5, -1.5], [0, 4.75, -1.7]], 0.2, FIN), plate([[0, 4.8, -1.6], [0, 6.2, -2.6], [0, 4.4, -2.7]], 0.2, FIN_LO), plate([[0, 4.5, -2.6], [0, 5.6, -3.5], [0, 4.0, -3.7]], 0.2, FIN), plate([[0, 2.7, -4.9], [0, 5.5, -7.3], [0, 3.7, -6.7]], 0.2, FIN), plate([[0, 2.7, -4.9], [0, 3.7, -6.7], [0, 2.0, -6.7]], 0.2, FIN_LO), plate([[0, 2.7, -4.9], [0, 2.0, -6.7], [0, 0.5, -7.1]], 0.2, FIN));
  body.push(...[box(1.75, 2.55, 0.9, p.woodDark, -0.55, 0, 2.6), card(1.05, 2.0, FIN_LO, -0.55, 1.05, 3.1), block(2.1, 0.14, 1.2, PropColour.coral, -0.55, 2.62, 2.72)].map((g) => g.rotateY(-Math.PI / 2)), card(1.1, 1.1, LIT, 0.85, 2.7, 3.0).rotateY(Math.PI / 2));
  body.push(limb([[0, 5.0, 1.3, 0.26], [0, 6.7, 2.0, 0.19], [0, 7.7, 3.5, 0.14], [0, 7.75, 4.9, 0.1], [...TIP, 0.07]], DEEP_LO, 4));
  const [x, y, z] = TIP;
  const lure = [limb([[x, y + 0.02, z, 0.04], [x, y - HANG + 0.5, z, 0.04]], ROPE, 3), prism(0.1, 0.34, 0.24, 5, FIN, x, y - HANG + 0.4, z), facet(new SphereGeometry(0.52, 7, 5), LIT, x, y - HANG, z)];
  return { body: plain(body), lure: plain(lure).map((g) => swing(g, y, 1.5)) };
}

/** A fish of the catch, lying on its side along x. */
const catchOf = (colour: number): BufferGeometry[] => [limb([[0, 0, 0.42, 0.05, 0.6], [0, 0, 0.12, 0.17, 0.6], [0, 0, -0.3, 0.05, 0.6]], colour, 6), plate([[0, 0, -0.26], [0.17, 0.02, -0.52], [-0.17, 0.02, -0.52]], 0.05, colour)];

/** Weighs a hanging piece for the wind: still at `top`, all of `most` a metre and a half under it. */
export function swing(g: BufferGeometry, top: number, most: number): BufferGeometry {
  const at = g.getAttribute('position');
  return g.setAttribute('sway', new BufferAttribute(Float32Array.from({ length: at.count }, (_, i) => Math.max(0, Math.min(1, (top - at.getY(i)) / 1.5)) * most), 1));
}

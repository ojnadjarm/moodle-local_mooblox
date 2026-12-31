import { Color, Vector3, type BufferGeometry } from 'three';
import type { NameBoard, ShopParts } from '../../hub/hub-shops';
import { box, plaque, prism, without } from '../landmarks/shapes';
import { join, painted, skin, tag } from '../loft';
import type { LookPalette } from '../look';
import { PropColour } from '../props/prop-shapes';
import { Surface, type SurfaceId } from '../surfaces';
import { limb } from './tube';
import { apprenticeBuilder, BRASS, CREAM, masterBuilder, RED, YELLOW } from './people';

/** The two boatyards, front +z, ground y 0: a ship that is its own shed, and a boat stood on its end. */

type P3 = readonly [number, number, number];
const LIT = PropColour.lamp;
const TEAL = 0x2fa39a;
const TEAL_DARK = 0x1f7a78;
const RAW = 0xd9a066;
const RIB = 0xf0c894;
const as = (s: SurfaceId, ...g: BufferGeometry[]): BufferGeometry[] => g.map((x) => tag(x, s));
const standing = (g: BufferGeometry): BufferGeometry => without(g, 0, -1, 0);
const front = (...a: Parameters<typeof box>): BufferGeometry => without(box(...a), 0, 0, -1);
const at = (g: BufferGeometry[], x: number, y: number, z: number, yaw = 0, k = 1): BufferGeometry[] => g.map((q) => q.scale(k, k, k).rotateY(yaw).translate(x, y, z));

/** A cut through a hull: how far along, half beam, keel and gunwale heights. */
type Station = readonly [number, number, number, number];
/** A plank's edge across a side: [share of the half beam, share of the height]. */
const EDGES: readonly (readonly [number, number])[] = [[0.06, 0], [0.62, 0.1], [0.92, 0.32], [1, 0.56], [1, 0.79], [0.95, 1]];

/** A point on the hull: station `i`, plank edge `j`, side `s`. */
const onHull = (hull: readonly Station[], i: number, j: number, s: number): P3 => {
  const [x, w, k, g] = hull[i]!;
  const [fw, fh] = EDGES[j]!;
  return [x, k + fh * (g - k), s * fw * w];
};

/** One plank piece between two stations and two edges, painted outside and in; what frames it hides its edges. */
function plank(v: readonly P3[], out: Vector3, outer: number, inner: number, surface: SurfaceId): BufferGeometry[] {
  const q = v.map((a) => new Vector3(...a));
  const n = q[1]!.clone().sub(q[0]!).cross(q[3]!.clone().sub(q[0]!)).normalize();
  if (n.dot(out) < 0) n.negate();
  const face = (k: number, colour: number): BufferGeometry => {
    const w = q.map((a) => a.clone().addScaledVector(n, k * 0.04));
    const flip = w[1]!.clone().sub(w[0]!).cross(w[2]!.clone().sub(w[0]!)).dot(n) * k < 0;
    const c = new Color(colour);
    const at = (flip ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]).flatMap((i) => w[i]!.toArray());
    return tag(painted(at, Array.from({ length: 6 }, () => [c.r, c.g, c.b]).flat()), k > 0 ? surface : Surface.wood);
  };
  return [face(1, outer), face(-1, inner)];
}

export const SHIP_NAME: NameBoard = { y: 2.62, z: 0.86, w: 2.3, h: 1.15 };
/** Where the name hangs along the ship's side. */
export const SHIP_NAME_X = -2.25;
/** The ship on the stocks, stern to bow, and its middle (z). */
const SHIP: readonly Station[] = [[-3.95, 0.95, 1.35, 5.3], [-3.2, 1.4, 0.8, 5.05], [-2.1, 1.7, 0.6, 4.9], [-0.7, 1.8, 0.55, 4.8], [0.55, 1.78, 0.55, 3.3], [1.7, 1.6, 0.58, 3.4], [2.75, 1.15, 0.75, 3.75], [3.55, 0.55, 1.15, 4.3], [4.05, 0.07, 1.7, 4.95]];
const SHIP_Z = -1.0;
const DECK = 0.72;

/**
 * The Boatyard: a ship on the stocks that is its own shed. The finished stern is the house (lit windows, a lantern), the bow is
 * still bare ribs; where the next plank goes on, the ship stands open and the boatbuilder works in it. Its mast is the yard's
 * crane, a small boat hanging from it.
 */
export function shipYard(p: LookPalette): ShopParts {
  const solid: BufferGeometry[] = [];
  const trim: BufferGeometry[] = [];
  const hull: BufferGeometry[] = [];
  const inside = [0xb0733f, 0x9c6236];
  const paint = [0xb8433c, 0xb8433c, CREAM, TEAL, TEAL];
  for (let i = 0; i + 1 < SHIP.length; i++) for (const s of [-1, 1]) for (let j = 0; j < 5; j++) {
    // Kid's side: whole to the mast, then only its lowest planks.
    const stern = i < 3;
    if (s > 0 && !stern && j > 1) continue;
    // Far side forward: the top plank is still missing too.
    if (s < 0 && !stern && j > 3) continue;
    const v = [onHull(SHIP, i, j, s), onHull(SHIP, i + 1, j, s), onHull(SHIP, i + 1, j + 1, s), onHull(SHIP, i, j + 1, s)];
    hull.push(...plank(v, new Vector3(0, 0, s), stern ? paint[j]! : [RAW, 0xc78d55, RAW, 0xc78d55][j]!, inside[j % 2]!, stern && j > 1 ? Surface.metal : Surface.wood));
  }
  // The transom, the castle's front wall and its deck.
  const wall = (i: number, x: number, colour: number, from: number): BufferGeometry => {
    const half = [...EDGES.keys()].filter((j) => j >= from);
    const ringOf = (dx: number): Vector3[] => [...half.map((j) => onHull(SHIP, i, j, 1)), ...half.reverse().map((j) => onHull(SHIP, i, j, -1))].map(([, y, z]) => new Vector3(x + dx, y, z));
    return tag(skin([ringOf(-0.06), ringOf(0.06)], colour), Surface.wood);
  };
  hull.push(wall(0, -3.95, TEAL_DARK, 0), wall(3, -0.7, 0xb97a4a, 2));
  hull.push(...as(Surface.wood, box(3.2, 0.12, 3.0, p.wood, -2.3, 4.5, 0)));
  // Keel, stem and stern posts, the rails, a dark wale along the paint's edge.
  const line = (j: number, s: number, i0: number, i1: number, r: number, colour: number, out = 0): BufferGeometry => tag(limb(SHIP.slice(i0, i1 + 1).map((_, k) => { const [x, y, z] = onHull(SHIP, i0 + k, j, s); return [x, y, z + s * out, r] as const; }), colour, 5), Surface.wood);
  hull.push(tag(limb(SHIP.map(([x, , k]) => [x, k - 0.06, 0, 0.17] as const), p.woodDark, 5), Surface.wood));
  hull.push(tag(limb([[4.05, 1.6, 0, 0.18], [4.3, 3.2, 0, 0.18], [4.35, 5.1, 0, 0.17], [4.05, 5.75, 0, 0.14], [3.65, 5.7, 0, 0.1]], p.woodDark, 5), Surface.wood));
  for (const s of [-1, 1]) hull.push(line(5, s, 0, 3, 0.13, p.woodDark), line(2, s, 0, 3, 0.09, p.woodDark, 0.06));
  hull.push(line(3, -1, 0, 3, 0.07, BRASS, 0.05));
  hull.push(line(5, -1, 3, 8, 0.11, p.woodDark));
  // The bare ribs on the kid's side; the place where the boatbuilder stands is open.
  const rib = (x: number, s: number): BufferGeometry => {
    const i = SHIP.findIndex((q, k) => x >= q[0] && x <= SHIP[k + 1]![0]);
    const t = (x - SHIP[i]![0]) / (SHIP[i + 1]![0] - SHIP[i]![0]);
    return tag(limb(EDGES.map((_, j) => { const [a, b] = [onHull(SHIP, i, j, s), onHull(SHIP, i + 1, j, s)]; return [x, a[1] + (b[1] - a[1]) * t, (a[2] + (b[2] - a[2]) * t) * 0.97, 0.12] as const; }), RIB, 4), Surface.wood);
  };
  for (const x of [-0.35, 0.3, 2.75, 3.25, 3.7]) hull.push(rib(x, 1));
  for (const x of [0.3, 1.1, 1.9, 2.75, 3.4]) hull.push(rib(x, -1));
  hull.push(tag(limb([[2.75, 3.72, 1.1, 0.09], [3.55, 4.28, 0.52, 0.09], [4.15, 4.95, 0.05, 0.09]], p.woodDark, 5), Surface.wood));
  hull.push(...as(Surface.wood, box(4.2, 0.12, 2.6, p.wood, 1.2, DECK - 0.12, 0)));
  solid.push(join(at(hull, 0, 0, SHIP_Z)));
  // The plank going on: fast to the ribs at the mast, its free end sprung out on a trestle; clamps hold it.
  const y = 1.72;
  const next: readonly P3[] = [[-0.7, y, 0.86], [0.6, y, 0.92], [1.9, y - 0.03, 1.02], [3.1, y - 0.08, 1.4], [3.75, y - 0.1, 1.85]];
  solid.push(tag(skin(next.map(([x, h, z]) => [[-0.27, -0.06], [0.27, -0.06], [0.27, 0.06], [-0.27, 0.06]].map(([a, b]) => new Vector3(x, h + a!, z + b!))), 0xecc08a), Surface.wood));
  for (const x of [-0.35, 0.3]) for (const dy of [-0.13, 0.13]) solid.push(plaque(0.05, 0.06, 6, 0x3d4158, x, y + dy, 1.0));
  for (const s of [-1, 1]) solid.push(...as(Surface.wood, limb([[3.5, 1.5, 1.72, 0.08], [3.5 + s * 0.12, 0, 1.72 + s * 0.5, 0.08]], p.woodDark, 4)));
  solid.push(...as(Surface.wood, box(0.16, 0.14, 1.0, p.woodDark, 3.5, 1.36, 1.7)));
  // Windows of the house in the stern, its name between them and the red.
  const panes: BufferGeometry[] = [];
  for (const x of [-3.2, -2.2, -1.2]) {
    const z = SHIP_Z + 1.78 - Math.max(0, -2.4 - x) * 0.42;
    const turn = x < -3 ? -0.36 : 0;
    const w = [front(0.72, 0.8, 0.2, BRASS, 0, 0, 0), front(0.54, 0.62, 0.26, LIT, 0, 0.09, 0), front(0.06, 0.62, 0.32, BRASS, 0, 0.09, 0), front(0.54, 0.06, 0.32, BRASS, 0, 0.38, 0)];
    panes.push(...at(w, x, 3.72, z, turn));
  }
  solid.push(join(panes));
  solid.push(...as(Surface.wood, front(SHIP_NAME.w + 0.2, SHIP_NAME.h + 0.2, 0.16, p.woodDark, SHIP_NAME_X, SHIP_NAME.y - SHIP_NAME.h / 2 - 0.1, SHIP_NAME.z - 0.1)));
  // The stern lantern.
  solid.push(limb([[-3.7, 5.1, SHIP_Z, 0.07], [-4.0, 5.9, SHIP_Z, 0.07]], 0x3d4158, 5), prism(0.24, 0.18, 0.5, 6, LIT, -4.0, 5.95, SHIP_Z), prism(0.04, 0.32, 0.28, 6, BRASS, -4.0, 6.45, SHIP_Z), prism(0.22, 0.22, 0.08, 6, BRASS, -4.0, 5.88, SHIP_Z));
  // The mast is the crane: a boom out over the bow, its tackle, a small finished boat in the slings.
  const [mx, mz] = [-0.35, SHIP_Z];
  const boom: P3 = [2.6, 8.1, SHIP_Z + 0.9];
  solid.push(...as(Surface.wood, limb([[mx, 0.7, mz, 0.22], [mx, 8.9, mz, 0.15]], p.wood, 7), limb([[mx + 0.15, 5.2, mz, 0.14], [...boom, 0.1]], p.woodDark, 6)));
  solid.push(prism(0.24, 0.24, 0.16, 8, BRASS, mx, 5.05, mz), prism(0.2, 0.2, 0.14, 8, BRASS, mx, 8.75, mz), prism(0.13, 0.13, 0.3, 6, 0x3d4158, boom[0], boom[1] - 0.42, boom[2]));
  trim.push(limb([[mx, 8.8, mz, 0.035], [...boom, 0.035]], CREAM, 3), limb([[boom[0], boom[1], boom[2], 0.03], [boom[0], 6.95, boom[2], 0.03]], CREAM, 3));
  for (const s of [-1, 1]) trim.push(limb([[boom[0], 6.95, boom[2], 0.03], [boom[0] + s * 0.85, 6.0, boom[2] + 0.42, 0.03]], CREAM, 3), limb([[boom[0], 6.95, boom[2], 0.03], [boom[0] + s * 0.85, 6.0, boom[2] - 0.42, 0.03]], CREAM, 3));
  solid.push(join(at(rowboat(p, [RED, CREAM]), boom[0], 5.35, boom[2])));
  // Stocks: keel blocks, shores against the hull, the slip's two rails.
  for (const x of [-3.0, -1.2, 0.8, 2.6]) solid.push(...as(Surface.wood, standing(box(0.5, 0.5, 1.5, p.woodDark, x, 0.05, SHIP_Z))));
  for (const [x, top] of [[-3.1, 1.75], [-1.5, 1.7], [2.2, 1.35]] as const) solid.push(...as(Surface.wood, limb([[x, top, SHIP_Z + 1.62, 0.09], [x - 0.1, 0, SHIP_Z + 2.7, 0.09]], p.wood, 5), standing(box(0.5, 0.1, 0.5, p.woodDark, x - 0.1, 0, SHIP_Z + 2.68))));
  // The next planks, cut and stacked; the three paints of the hull.
  for (let k = 0; k < 3; k++) solid.push(...as(Surface.wood, box(2.5 - k * 0.5, 0.14, 0.42 - k * 0.06, [RAW, 0xecc08a, RAW][k]!, -2.35, k * 0.15, 2.35)));
  [TEAL, CREAM, 0xb8433c].forEach((c, k) => solid.push(standing(prism(0.21, 0.19, 0.42, 8, 0xc9ced8, 1.35 + k * 0.5, 0, 2.0)), prism(0.18, 0.18, 0.03, 8, c, 1.35 + k * 0.5, 0.42, 2.0)));
  solid.push(join(at(masterBuilder([-0.62, 1.66, 1.02], [-0.2, 0.06]), 1.45, DECK, SHIP_Z + 0.82)));
  return { solid, trim };
}

/** A rowboat 2.7 m long, bow +x, keel at y 0: two planks a side in `paint`, seats, an open top. */
function rowboat(p: LookPalette, paint: readonly [number, number]): BufferGeometry[] {
  const S: readonly Station[] = [[-1.2, 0.42, 0.12, 0.78], [-0.5, 0.58, 0, 0.68], [0.4, 0.55, 0, 0.7], [1.0, 0.28, 0.12, 0.84], [1.4, 0.03, 0.4, 1.0]];
  const E = [[0.1, 0], [0.8, 0.4], [1, 1]] as const;
  const q = (i: number, j: number, s: number): P3 => [S[i]![0], S[i]![2] + E[j]![1] * (S[i]![3] - S[i]![2]), s * E[j]![0] * S[i]![1]];
  const out: BufferGeometry[] = [];
  for (let i = 0; i + 1 < S.length; i++) for (const s of [-1, 1]) for (let j = 0; j < 2; j++) out.push(...plank([q(i, j, s), q(i + 1, j, s), q(i + 1, j + 1, s), q(i, j + 1, s)], new Vector3(0, 0, s), paint[j]!, 0xb97a4a, Surface.metal));
  out.push(...as(Surface.wood, box(0.08, 0.6, 0.8, p.woodDark, -1.2, 0.16, 0), box(0.3, 0.07, 1.0, p.wood, -0.45, 0.46, 0), box(0.3, 0.07, 0.95, p.wood, 0.45, 0.48, 0), limb(S.map(([x, , k]) => [x, k, 0, 0.07] as const), p.woodDark, 4)));
  return out;
}

export const UPRIGHT_NAME: NameBoard = { y: 3.52, z: -0.02, w: 1.5, h: 0.66 };
/** The boat on its end: [height, half beam, depth behind the rim]. */
const UPRIGHT: readonly (readonly [number, number, number])[] = [[0, 1.02, 0.95], [1.0, 1.36, 1.25], [2.2, 1.46, 1.3], [3.4, 1.22, 1.12], [4.5, 0.72, 0.75], [5.3, 0.2, 0.3], [5.62, 0.04, 0.05]];
const RIM_Z = -0.3;

/**
 * The small Boatyard: an old boat stood on its end is the hut, its seats are the shelves. In front of it the apprentice
 * paints a rowboat turned over on trestles, as far as the brush has come.
 */
export function uprightYard(p: LookPalette): ShopParts {
  const solid: BufferGeometry[] = [];
  // The shell: four planks a side from the rim round to the keel at the back.
  const across: readonly (readonly [number, number])[] = [[1, 0], [0.98, 0.34], [0.8, 0.68], [0.46, 0.92], [0.05, 1]];
  const q = (i: number, j: number, s: number): P3 => { const [y, w, d] = UPRIGHT[i]!; const [fw, fd] = across[j]!; return [s * w * fw, y, RIM_Z - d * fd]; };
  const paint = [CREAM, TEAL, TEAL, 0xb8433c];
  for (let i = 0; i + 1 < UPRIGHT.length; i++) for (const s of [-1, 1]) for (let j = 0; j < 4; j++) {
    solid.push(...plank([q(i, j, s), q(i, j + 1, s), q(i + 1, j + 1, s), q(i + 1, j, s)], new Vector3(s, 0, -0.6), paint[j]!, j % 2 ? 0xc98d57 : 0xb0733f, Surface.wood));
  }
  // Rim, keel and three ribs.
  for (const s of [-1, 1]) solid.push(...as(Surface.metal, limb(UPRIGHT.map(([y, w]) => [s * w, y, RIM_Z, 0.13] as const), TEAL, 5)));
  for (const i of [1, 3, 4]) solid.push(...as(Surface.wood, limb([-1, 1].flatMap((s) => (s < 0 ? [0, 2, 4] : [2, 0]).map((j) => { const [x, y, z] = q(i, j, s); return [x * 0.93, y, z * 0.95, 0.075] as const; })), RIB, 4)));
  solid.push(...as(Surface.wood, limb(UPRIGHT.map(([y, , d]) => [0, y, RIM_Z - d - 0.03, 0.13] as const), p.woodDark, 5)));
  solid.push(...as(Surface.wood, standing(box(2.5, 0.22, 1.7, p.woodDark, 0, 0, RIM_Z - 0.35))));
  // Its seats are the shelves: paints on one, the lamp on the other; the name on the top one's edge.
  const seat = (y: number, w: number, d: number): void => void solid.push(...as(Surface.wood, box(w * 2, 0.12, d, 0xd9a066, 0, y, RIM_Z - d / 2 + 0.08)));
  seat(2.1, 1.42, 0.8);
  seat(3.05, 1.28, 0.7);
  [TEAL, YELLOW, RED, 0x2f7fe0].forEach((c, k) => solid.push(prism(0.2, 0.18, 0.4, 8, 0xc9ced8, -0.82 + k * 0.55, 2.22, RIM_Z - 0.28), prism(0.215, 0.215, 0.13, 8, c, -0.82 + k * 0.55, 2.5, RIM_Z - 0.28)));
  solid.push(...as(Surface.wood, front(UPRIGHT_NAME.w + 0.14, UPRIGHT_NAME.h + 0.14, 0.12, p.woodDark, 0, UPRIGHT_NAME.y - UPRIGHT_NAME.h / 2 - 0.07, UPRIGHT_NAME.z - 0.08)));
  solid.push(prism(0.17, 0.14, 0.32, 6, LIT, 0, 4.12, RIM_Z - 0.15), prism(0.03, 0.22, 0.2, 6, BRASS, 0, 4.44, RIM_Z - 0.15), limb([[0, 4.6, RIM_Z - 0.15, 0.03], [0, 5.05, RIM_Z - 0.12, 0.03]], 0x3d4158, 4));
  // A pair of oars leaning on it.
  for (const [x, lean] of [[-1.66, 0.42], [-2.1, 0.36]] as const) solid.push(...as(Surface.wood, limb([[x - 0.2, 0, 0.35, 0.06], [x + lean * 0.78, 3.0, RIM_Z + 0.2, 0.06]], 0xe0b07a, 5)), limb([[x + lean * 0.76, 2.9, RIM_Z + 0.22, 0.08, 0.5], [x + lean * 0.86, 3.25, RIM_Z + 0.19, 0.19, 0.3], [x + lean, 4.0, RIM_Z + 0.12, 0.17, 0.3], [x + lean * 1.02, 4.08, RIM_Z + 0.12, 0.1, 0.3]], 0x2f7fe0, 6));
  // The rowboat turned over on two trestles: red as far as the apprentice has come.
  const [bx, bz] = [-0.62, 1.55];
  for (const dx of [-0.7, 0.6]) {
    for (const s of [-1, 1]) solid.push(...as(Surface.wood, limb([[bx + dx, 0.66, bz + s * 0.2, 0.06], [bx + dx, 0, bz + s * 0.5, 0.06]], p.woodDark, 4)));
    solid.push(...as(Surface.wood, box(0.14, 0.12, 1.25, p.woodDark, bx + dx, 0.62, bz)));
  }
  solid.push(join(at(overturned(p, 0.15), bx, 0.74, bz)));
  // The pot at the apprentice's feet.
  solid.push(standing(prism(0.23, 0.2, 0.42, 8, 0xc9ced8, 0.95, 0, 2.25)), prism(0.2, 0.2, 0.03, 8, RED, 0.95, 0.42, 2.25));
  solid.push(join(at(apprenticeBuilder([-0.25, 1.42, 1.42], [0.75, 0.04]), 1.72, 0, 1.2, -1.25)));
  return { solid, trim: [] };
}

/** A rowboat keel up, bow -x, red where x is past `wet`. */
function overturned(p: LookPalette, wet: number): BufferGeometry[] {
  const S: readonly (readonly [number, number, number])[] = [[1.25, 0.5, 0.5], [0.7, 0.6, 0.62], [0.15, 0.63, 0.66], [-0.2, 0.61, 0.65], [-0.6, 0.54, 0.61], [-1.05, 0.32, 0.46], [-1.45, 0.04, 0.2]];
  const E = [[1, 0], [0.92, 0.5], [0.5, 0.9], [0.06, 1]] as const;
  const ringOf = ([x, w, h]: readonly [number, number, number]): Vector3[] => [...E.map(([a, b]) => new Vector3(x, b * h, a * w)), ...[...E].reverse().map(([a, b]) => new Vector3(x, b * h, -a * w))];
  const out: BufferGeometry[] = [tag(skin(S.map(ringOf), (q) => (q.x > (q.y > 0.35 ? wet : wet - 0.4) ? RED : q.y > 0.35 ? RAW : 0xecc08a)), Surface.wood)];
  out.push(...as(Surface.wood, limb(S.map(([x, , h]) => [x, h + 0.02, 0, 0.07] as const), p.woodDark, 4)));
  for (const s of [-1, 1]) out.push(...as(Surface.wood, limb(S.map(([x, w]) => [x, 0.04, s * (w + 0.02), 0.06] as const), CREAM, 4)));
  return out;
}

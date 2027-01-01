import { Color, Matrix4, Quaternion, Vector3, type BufferGeometry } from 'three';
import type { NameBoard, ShopParts } from '../../hub/hub-shops';
import { LIT, type Drive, type Part } from '../clockwork';
import { box, card, plaque, prism } from '../landmarks/shapes';
import { painted, skin, tag } from '../loft';
import type { LookPalette } from '../look';
import { Surface, type SurfaceId } from '../surfaces';
import { as, BRASS, front, lantern, limb, plain, standing } from './bits';
import { LAID_BACK, masterBuilder, SWING_DOWN, SWING_OUT } from './masters';
import { CREAM, ease, RED, Watch, workerParts, type P3 } from './people';

/** The hub's Boatyard, front +z, ground y 0: a half-built ship that is its own shed, the master boatbuilder in its open side. */

const TEAL = 0x2fa39a;
const TEAL_DARK = 0x1f7a78;
const HULL_RED = 0xb8433c;
const RAW = 0xd9a066;
const RAW_LO = 0xc78d55;
const NEW = 0xecc08a;
const RIB = 0xf0c894;
const IRON = 0x3d4158;

/** The name on the ship's side, and how far along it. */
export const SHIP_NAME: NameBoard = { y: 2.62, z: 1.0, w: 2.3, h: 1.15 };
export const SHIP_NAME_X = -2.25;

/** A cut through a hull: how far along, half beam, keel and gunwale heights. */
type Station = readonly [number, number, number, number];
/** A plank's edge across a side: [share of the half beam, share of the height]. */
const EDGES: readonly (readonly [number, number])[] = [[0.06, 0], [0.62, 0.1], [0.92, 0.32], [1, 0.56], [1, 0.79], [0.95, 1]];
/** The ship on the stocks, stern to bow, its middle (z), its deck, and the station where the finished part ends. */
const SHIP: readonly Station[] = [[-3.95, 0.95, 1.35, 5.3], [-3.2, 1.4, 0.8, 5.05], [-2.1, 1.7, 0.6, 4.9], [-0.7, 1.8, 0.55, 4.8], [0.55, 1.78, 0.55, 3.3], [1.7, 1.6, 0.58, 3.4], [2.75, 1.15, 0.75, 3.75], [3.55, 0.55, 1.15, 4.3], [4.05, 0.07, 1.7, 4.95]];
const SHIP_Z = -1.0;
const DECK = 0.72;
const DONE = 3;
/** The mast, and the end of its boom. */
const MAST = -0.35;
const BOOM: P3 = [2.6, 8.1, SHIP_Z + 0.9];

/** A point on the hull: station `i`, plank edge `j`, side `s`. */
const onHull = (i: number, j: number, s: number): P3 => {
  const [x, w, k, g] = SHIP[i]!;
  const [fw, fh] = EDGES[j]!;
  return [x, k + fh * (g - k), s * fw * w];
};

/** One plank piece between two stations and two edges, painted outside and in; what frames it hides its edges. */
function plank(v: readonly P3[], side: number, outer: number, inner: number, surface: SurfaceId): BufferGeometry[] {
  const q = v.map((a) => new Vector3(...a));
  const n = q[1]!.clone().sub(q[0]!).cross(q[3]!.clone().sub(q[0]!)).normalize();
  if (n.z * side < 0) n.negate();
  const face = (k: number, colour: number): BufferGeometry => {
    const w = q.map((a) => a.clone().addScaledVector(n, k * 0.04));
    const flip = w[1]!.clone().sub(w[0]!).cross(w[2]!.clone().sub(w[0]!)).dot(n) * k < 0;
    const c = new Color(colour);
    const at = (flip ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]).flatMap((i) => w[i]!.toArray());
    return tag(painted(at, Array.from({ length: 6 }, () => [c.r, c.g, c.b]).flat()), k > 0 ? surface : Surface.wood);
  };
  return [face(1, outer), face(-1, inner)];
}

/** The hull's planks with its two cross walls and decks: whole to the mast; forward only the lowest planks on the kid's side, all but the top one on the far side. `far`: two planks as one, no inside where the house closes it. */
function planking(p: LookPalette, far = false): BufferGeometry[] {
  const out: BufferGeometry[] = [];
  const paint = [HULL_RED, HULL_RED, CREAM, TEAL, TEAL];
  for (let i = 0; i + 1 < SHIP.length; i++) for (const s of [-1, 1]) for (let j = 0; j < 5; j++) {
    const stern = i < DONE;
    const wide = far && j !== (stern ? 2 : 4) ? 2 : 1;
    if (!stern && j > (s > 0 ? 1 : 3)) continue;
    const faces = plank([onHull(i, j, s), onHull(i + 1, j, s), onHull(i + 1, j + wide, s), onHull(i, j + wide, s)], s, stern ? paint[j]! : j % 2 ? RAW_LO : RAW, j % 2 ? 0x9c6236 : 0xb0733f, stern && j > 1 ? Surface.metal : Surface.wood);
    out.push(...(far && stern ? faces.slice(0, 1) : faces));
    j += wide - 1;
  }
  const wall = (i: number, colour: number, from: number): BufferGeometry => {
    const half = [...EDGES.keys()].filter((j) => j >= from);
    const ring = (dx: number): Vector3[] => [...half.map((j) => onHull(i, j, 1)), ...[...half].reverse().map((j) => onHull(i, j, -1))].map(([x, y, z]) => new Vector3(x + dx, y, z));
    return tag(skin([ring(-0.06), ring(0.06)], colour), Surface.wood);
  };
  out.push(wall(0, TEAL_DARK, 0), wall(DONE, 0xb97a4a, 1), ...as(Surface.wood, box(2.4, 0.12, 2.6, p.wood, -1.95, 4.5, 0), box(4.2, 0.12, 2.6, p.wood, 1.2, DECK - 0.12, 0)));
  return out.map((g) => g.translate(0, 0, SHIP_Z));
}

/** A rib up the hull's side at `x`. */
function rib(x: number, s: number, sides: number): BufferGeometry {
  const i = SHIP.findIndex((q, k) => x >= q[0] && x <= SHIP[k + 1]![0]);
  const t = (x - SHIP[i]![0]) / (SHIP[i + 1]![0] - SHIP[i]![0]);
  return tag(limb(EDGES.map((_, j) => {
    const [a, b] = [onHull(i, j, s), onHull(i + 1, j, s)];
    return [x, a[1] + (b[1] - a[1]) * t, (a[2] + (b[2] - a[2]) * t) * 0.97 + SHIP_Z, 0.12] as const;
  }), RIB, sides), Surface.wood);
}
const RIBS = [[-0.35, 1], [0.3, 1], [2.75, 1], [3.25, 1], [3.7, 1], [0.3, -1], [1.1, -1], [1.9, -1], [2.75, -1], [3.4, -1]] as const;

/** A timber along plank edge `j` from station `from` to `to`. */
const strake = (j: number, s: number, from: number, to: number, r: number, colour: number, out = 0, sides = 5): BufferGeometry =>
  tag(limb(SHIP.slice(from, to + 1).map((_, k) => { const [x, y, z] = onHull(from + k, j, s); return [x, y, z + s * out + SHIP_Z, r] as const; }), colour, sides), Surface.wood);

/** Keel and stem, the rails, mast and boom. */
function timbers(p: LookPalette, sides: number): BufferGeometry[] {
  const out = [limb(SHIP.map(([x, , k]) => [x, k - 0.06, SHIP_Z, 0.17] as const), p.woodDark, sides), limb([[4.05, 1.6, SHIP_Z, 0.18], [4.3, 3.2, SHIP_Z, 0.18], [4.35, 5.1, SHIP_Z, 0.17], [4.05, 5.75, SHIP_Z, 0.14], [3.65, 5.7, SHIP_Z, 0.1]], p.woodDark, sides)];
  out.push(limb([[MAST, 0.7, SHIP_Z, 0.22], [MAST, 8.9, SHIP_Z, 0.15]], p.wood, sides + 2), limb([[MAST + 0.15, 5.2, SHIP_Z, 0.14], [...BOOM, 0.1]], p.woodDark, sides + 1));
  return [...as(Surface.wood, ...out), strake(5, 1, 0, DONE, 0.13, p.woodDark, 0, sides), strake(5, -1, 0, 8, 0.13, p.woodDark, 0, sides)];
}

/** The plank going on: fast to the ribs at the mast, its free end sprung out on the trestle. */
const NEXT: readonly P3[] = [[-0.7, 1.72, 0.86], [0.6, 1.72, 0.92], [1.9, 1.69, 1.02], [3.1, 1.64, 1.4], [3.75, 1.62, 1.85]];
const nextPlank = (): BufferGeometry => tag(skin(NEXT.map(([x, h, z]) => [[-0.27, -0.06], [0.27, -0.06], [0.27, 0.06], [-0.27, 0.06]].map(([a, b]) => new Vector3(x, h + a!, z + b!))), NEW), Surface.wood);

/** The house's windows: along, out to the hull, turn with it; the stern's own stands apart. */
const WINDOWS = [[-3.0, 1.46, -0.266], [-2.1, 1.7, -0.13], [-1.2, 1.77, -0.07]] as const;
/** Puts a window piece, its middle at 0 facing +z, in the hull: side `s`, window `k`. */
const inHull = (g: BufferGeometry, k: number, s: number): BufferGeometry => {
  const [x, out, turn] = WINDOWS[k]!;
  return g.rotateY(s > 0 ? turn : Math.PI - turn).translate(x, 4.12, s * out).translate(0, 0, SHIP_Z);
};
/** Puts a piece on the stern, facing out of it. */
const onStern = (g: BufferGeometry): BufferGeometry => g.rotateY(-Math.PI / 2).translate(-4.0, 0, SHIP_Z);

/** The ship on its stocks with the crane and what lies round it; `small` shows from close by. */
export function shipYard(p: LookPalette): ShopParts & { readonly small: BufferGeometry[] } {
  const solid: BufferGeometry[] = [...planking(p), ...timbers(p, 5), ...RIBS.map(([x, s]) => rib(x, s, 4)), nextPlank()];
  const trim: BufferGeometry[] = [];
  const small: BufferGeometry[] = [];
  for (const s of [-1, 1]) trim.push(strake(2, s, 0, DONE, 0.09, p.woodDark, 0.06), strake(3, s, 0, DONE, 0.07, BRASS, 0.05));
  solid.push(tag(limb([[2.75, 3.72, 1.1 + SHIP_Z, 0.09], [3.55, 4.28, 0.52 + SHIP_Z, 0.09], [4.15, 4.95, 0.05 + SHIP_Z, 0.09]], p.woodDark, 5), Surface.wood));
  // The plank's bolts and its trestle.
  for (const x of [-0.35, 0.3]) for (const dy of [-0.13, 0.13]) small.push(plaque(0.05, 0.06, 6, IRON, x, 1.72 + dy, 0.99));
  for (const s of [-1, 1]) solid.push(...as(Surface.wood, limb([[3.5, 1.4, 1.72, 0.08], [3.5 + s * 0.12, 0, 1.72 + s * 0.5, 0.08]], p.woodDark, 4)));
  solid.push(...as(Surface.wood, box(0.16, 0.14, 1.0, p.woodDark, 3.5, 1.24, 1.7)));
  // Lit windows both sides and in the stern; the name between them and the red; the way from the house to the work.
  const pane = (w: number, h: number): BufferGeometry[] => [front(w + 0.18, h + 0.18, 0.2, BRASS, 0, -h / 2 - 0.09, 0), front(w, h, 0.26, LIT, 0, -h / 2, 0), front(0.06, h, 0.32, BRASS, 0, -h / 2, 0), front(w - 0.02, 0.06, 0.32, BRASS, 0, -0.03, 0)];
  for (const s of [-1, 1]) WINDOWS.forEach((_, k) => trim.push(...pane(0.54, 0.62).map((g) => inHull(g, k, s))));
  trim.push(...pane(1.0, 0.8).map((g) => onStern(g.translate(0, 4.1, 0))));
  solid.push(...as(Surface.wood, front(SHIP_NAME.w + 0.2, SHIP_NAME.h + 0.2, 0.3, p.woodDark, SHIP_NAME_X, SHIP_NAME.y - SHIP_NAME.h / 2 - 0.1, SHIP_NAME.z - 0.17)));
  trim.push(...as(Surface.wood, box(0.16, 2.1, 1.1, p.woodDark, -0.6, DECK, SHIP_Z + 0.75), box(0.2, 1.95, 0.9, RED, -0.58, DECK, SHIP_Z + 0.75)), plaque(0.06, 0.06, 6, BRASS, 0, 0, 0).rotateY(Math.PI / 2).translate(-0.46, 1.65, SHIP_Z + 1.08));
  // The rudder on the stern, and the lantern over it.
  solid.push(...as(Surface.wood, box(0.5, 2.4, 0.16, p.wood, -4.3, 0.95, SHIP_Z), box(0.16, 2.6, 0.22, p.woodDark, -4.08, 0.85, SHIP_Z)));
  for (const y of [1.3, 2.9]) trim.push(box(0.62, 0.12, 0.24, BRASS, -4.26, y, SHIP_Z));
  solid.push(limb([[-3.7, 5.1, SHIP_Z, 0.07], [-4.0, 5.9, SHIP_Z, 0.07]], IRON, 5), prism(0.24, 0.18, 0.5, 6, LIT, -4.0, 5.95, SHIP_Z), prism(0.04, 0.32, 0.28, 6, BRASS, -4.0, 6.45, SHIP_Z), prism(0.22, 0.22, 0.08, 6, BRASS, -4.0, 5.88, SHIP_Z));
  // The crane's tackle, a small finished boat in its slings.
  solid.push(prism(0.24, 0.24, 0.16, 8, BRASS, MAST, 5.05, SHIP_Z), prism(0.2, 0.2, 0.14, 8, BRASS, MAST, 8.75, SHIP_Z), prism(0.13, 0.13, 0.3, 6, IRON, BOOM[0], BOOM[1] - 0.42, BOOM[2]));
  const rope = (...q: P3[]): BufferGeometry => limb(q.map((a) => [...a, 0.032] as const), CREAM, 3);
  trim.push(rope([MAST, 8.8, SHIP_Z], BOOM), rope(BOOM, [BOOM[0], 6.95, BOOM[2]]), rope([BOOM[0] - 0.1, 7.7, BOOM[2]], [MAST + 0.27, 5.0, SHIP_Z + 0.1], [MAST + 0.27, 1.5, SHIP_Z + 0.1]));
  for (const s of [-1, 1]) for (const d of [-1, 1]) trim.push(rope([BOOM[0], 6.95, BOOM[2]], [BOOM[0] + s * 0.85, 6.0, BOOM[2] + d * 0.42]));
  // A lantern off the boom, to work by.
  trim.push(...lantern(0.6, 5.95, SHIP_Z + 0.28, 0.9));
  solid.push(...rowboat(p).map((g) => g.translate(BOOM[0], 5.35, BOOM[2])));
  // Keel blocks, shores against the hull on both sides.
  for (const x of [-3.0, -1.2, 0.8, 2.6]) solid.push(...as(Surface.wood, standing(box(0.5, 0.5, 1.5, p.woodDark, x, 0.05, SHIP_Z))));
  for (const [x, top, s] of [[-3.1, 1.75, 1], [-1.5, 1.7, 1], [2.2, 1.35, 1], [-2.9, 1.75, -1], [-0.8, 1.7, -1], [1.5, 1.5, -1]] as const) solid.push(...as(Surface.wood, limb([[x, top, SHIP_Z + s * 1.62, 0.09], [x - 0.1, 0, SHIP_Z + s * 2.6, 0.09]], p.wood, 5)));
  // The planks that come next, cut and stacked; the hull's three paints.
  for (let k = 0; k < 3; k++) solid.push(...as(Surface.wood, box(2.5 - k * 0.5, 0.14, 0.42 - k * 0.06, k % 2 ? NEW : RAW, -2.35, k * 0.15, 2.35)));
  [TEAL, CREAM, HULL_RED].forEach((c, k) => small.push(standing(prism(0.21, 0.19, 0.42, 8, 0xc9ced8, 1.35 + k * 0.5, 0, 2.0)), prism(0.18, 0.18, 0.03, 8, c, 1.35 + k * 0.5, 0.42, 2.0)));
  return { solid: plain(solid), trim: plain(trim), small: plain(small) };
}

/** A rowboat 2.7 m long, bow +x, keel at y 0: a red and a cream plank a side, seats, an open top. */
function rowboat(p: LookPalette): BufferGeometry[] {
  const S: readonly Station[] = [[-1.2, 0.42, 0.12, 0.78], [-0.5, 0.58, 0, 0.68], [0.4, 0.55, 0, 0.7], [1.0, 0.28, 0.12, 0.84], [1.4, 0.03, 0.4, 1.0]];
  const E = [[0.1, 0], [0.8, 0.4], [1, 1]] as const;
  const q = (i: number, j: number, s: number): P3 => [S[i]![0], S[i]![2] + E[j]![1] * (S[i]![3] - S[i]![2]), s * E[j]![0] * S[i]![1]];
  const out: BufferGeometry[] = [];
  for (let i = 0; i + 1 < S.length; i++) for (const s of [-1, 1]) for (let j = 0; j < 2; j++) out.push(...plank([q(i, j, s), q(i + 1, j, s), q(i + 1, j + 1, s), q(i, j + 1, s)], s, j ? CREAM : RED, 0xb97a4a, Surface.metal));
  return [...out, ...as(Surface.wood, box(0.08, 0.6, 0.8, p.woodDark, -1.2, 0.16, 0), box(0.3, 0.07, 1.0, p.wood, -0.45, 0.46, 0), box(0.3, 0.07, 0.95, p.wood, 0.45, 0.48, 0), limb(S.map(([x, , k]) => [x, k, 0, 0.07] as const), p.woodDark, 4))];
}

/** The ship from farther off, and the shadow it throws at any distance. */
export function shipFar(p: LookPalette): BufferGeometry[] {
  const out = [...planking(p, true), ...timbers(p, 3), ...RIBS.filter(([, s]) => s > 0).map(([x, s]) => {
    const [i, last] = [x < 0.55 ? DONE : x < 1.7 ? 4 : x < 2.75 ? 5 : x < 3.55 ? 6 : 7, EDGES.length - 1];
    const [a, b] = [onHull(i, 2, s), onHull(i, last, s)];
    return tag(limb([[x, a[1], a[2] * 0.9 + SHIP_Z, 0.11], [x, b[1], b[2] + SHIP_Z, 0.11]], RIB, 3), Surface.wood);
  }), nextPlank()];
  for (const s of [-1, 1]) WINDOWS.forEach((_, k) => out.push(inHull(card(0.72, 0.8, LIT, 0, 0, 0.14), k, s)));
  out.push(onStern(card(1.15, 0.95, LIT, 0, 4.1, 0.14)), ...as(Surface.wood, front(SHIP_NAME.w + 0.2, SHIP_NAME.h + 0.2, 0.3, p.woodDark, SHIP_NAME_X, SHIP_NAME.y - SHIP_NAME.h / 2 - 0.1, SHIP_NAME.z - 0.17), box(0.5, 2.4, 0.16, p.wood, -4.3, 0.95, SHIP_Z)));
  out.push(prism(0.24, 0.18, 0.5, 5, LIT, -4.0, 5.95, SHIP_Z), prism(0.04, 0.32, 0.28, 5, BRASS, -4.0, 6.45, SHIP_Z), box(0.06, 1.3, 0.06, CREAM, BOOM[0], 6.4, BOOM[2]));
  out.push(tag(skin([[-1.2, 0.42, 0.1, 0.78], [0.2, 0.58, 0, 0.7], [1.4, 0.04, 0.4, 1.0]].map(([x, w, k, g]) => [[w! * 0.5, k!], [w!, g!], [-w!, g!], [-w! * 0.5, k!]].map(([a, b]) => new Vector3(BOOM[0] + x!, 5.35 + b!, BOOM[2] + a!))), (_, n) => (n.y < -0.2 ? RED : CREAM)), Surface.wood));
  for (const x of [-3.0, 2.6]) out.push(box(0.5, 0.5, 1.5, p.woodDark, x, 0.05, SHIP_Z));
  for (const s of [-1, 1]) for (const x of [-3, 1.8]) out.push(tag(limb([[x, 1.7, SHIP_Z + s * 1.62, 0.09], [x - 0.1, 0, SHIP_Z + s * 2.6, 0.09]], p.wood, 3), Surface.wood));
  out.push(...as(Surface.wood, box(2.2, 0.4, 0.38, RAW, -2.35, 0, 2.35), box(0.16, 1.4, 0.9, p.woodDark, 3.5, 0, 1.72)));
  return plain(out);
}

/** Where the master stands. */
const STAND: P3 = [1.45, DECK, SHIP_Z + 0.82];

/** The master: body with the chisel, head, the arm with the mallet. */
export const masterBuilderParts = (): Part[] => workerParts(masterBuilder(), new Matrix4().makeTranslation(...STAND));

/** Taps in a row, seconds for each, and the look along the plank after them. */
const TAPS = { count: 3, each: 1.15, rest: 5.5 } as const;

/** Three taps of the mallet on the chisel, then a rest with the mallet on the shoulder; a kid who comes is looked at first. */
export function masterBuilderDrive(): Drive {
  const watch = new Watch();
  const [still, a, b] = [new Quaternion(), new Quaternion(), new Quaternion()];
  let clock = 0;
  return (rig, t, dt, works) => {
    watch.step(works.kid, STAND[0], STAND[2], 0, dt);
    clock += dt * (1 - watch.look);
    const s = clock % (TAPS.count * TAPS.each + TAPS.rest);
    const at = s < TAPS.count * TAPS.each ? (s / TAPS.each) % 1 : 1;
    // Up a little slower than down.
    const down = at < 0.45 ? ease(at / 0.45) ** 2 : 1 - ease((at - 0.52) / 0.48);
    const away = ease((s - TAPS.count * TAPS.each - 0.8) / 0.8) * ease((TAPS.count * TAPS.each + TAPS.rest - s) / 0.8);
    a.slerpQuaternions(b.slerpQuaternions(still, LAID_BACK, away), SWING_OUT, down);
    b.slerpQuaternions(SWING_OUT, SWING_DOWN, down);
    rig.spin(2, a.slerp(b, down));
    const yaw = -0.3 + away * (0.75 + Math.sin(t * 0.4) * 0.05);
    rig.pose(1, yaw + (watch.yaw - yaw) * watch.look, 0.2 * (1 - watch.look) + down * 0.05 + watch.look * 0.06, 0);
  };
}

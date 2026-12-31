import { Color, Matrix4, Vector3, type BufferGeometry } from 'three';
import type { NameBoard, ShopParts } from '../../hub/hub-shops';
import { type Drive, type Part } from '../clockwork';
import { box, prism, without } from '../landmarks/shapes';
import { painted, skin, tag } from '../loft';
import type { LookPalette } from '../look';
import { Surface } from '../surfaces';
import { as, lantern, limb, standing } from './bits';
import { apprenticeBuilder, CREAM, ease, RED, Watch, workerParts, YELLOW, type P3 } from './people';

/** The small Boatyard, front +z, ground y 0: an old boat stood on its end, its seats the shelves, and an apprentice painting a rowboat before it. */

const TEAL = 0x2fa39a;
const RAW = 0xd9a066;
const BLUE = 0x2f7fe0;
const TIN = 0xc9ced8;

/** One plank between four corners, painted outside (towards `out`) and in; what frames it hides its edges. */
function plank(v: readonly P3[], out: Vector3, outer: number, inner: number): BufferGeometry[] {
  const q = v.map((a) => new Vector3(...a));
  const n = q[1]!.clone().sub(q[0]!).cross(q[3]!.clone().sub(q[0]!)).normalize();
  const turned = n.dot(out) < 0;
  if (turned) n.negate();
  const face = (side: number, colour: number): BufferGeometry => {
    const w = q.map((a) => a.clone().addScaledVector(n, side * 0.04));
    const c = new Color(colour);
    const order = turned === side > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3];
    return tag(painted(order.flatMap((i) => w[i]!.toArray()), order.flatMap(() => [c.r, c.g, c.b])), Surface.wood);
  };
  return [face(1, outer), face(-1, inner)];
}

export const HUT_NAME: NameBoard = { y: 3.52, z: -0.02, w: 1.5, h: 0.66 };
/** The boat on its end: [height, half beam, depth behind the rim]; its planks round from the rim to the keel: [share of the beam, of the depth]. */
const HULL: readonly (readonly [number, number, number])[] = [[0, 1.02, 0.95], [1.0, 1.36, 1.25], [2.2, 1.46, 1.3], [3.4, 1.22, 1.12], [4.5, 0.72, 0.75], [5.3, 0.2, 0.3], [5.62, 0.04, 0.05]];
const ROUND: readonly (readonly [number, number])[] = [[1, 0], [0.98, 0.34], [0.8, 0.68], [0.46, 0.92], [0.05, 1]];
const RIM_Z = -0.3;
const onHull = (i: number, j: number, s: number): P3 => {
  const [y, w, d] = HULL[i]!;
  const [fw, fd] = ROUND[j]!;
  return [s * w * fw, y, RIM_Z - d * fd];
};
/** Where the rowboat lies, and the apprentice stands: facing its near end. */
const BOAT = [-0.62, 0.725, 1.55] as const;
const STAND = { x: 1.5, z: 1.2, turn: -1.25 } as const;

export function boatHut(p: LookPalette): ShopParts {
  const solid: BufferGeometry[] = [];
  const trim: BufferGeometry[] = [];
  const paint = [CREAM, TEAL, TEAL, 0xb8433c];
  for (let i = 0; i + 1 < HULL.length; i++) for (const s of [-1, 1]) for (let j = 0; j < 4; j++) {
    solid.push(...plank([onHull(i, j, s), onHull(i, j + 1, s), onHull(i + 1, j + 1, s), onHull(i + 1, j, s)], new Vector3(s, 0, -0.6), paint[j]!, j % 2 ? 0xc98d57 : 0xb0733f));
  }
  // Rim, keel, three ribs, the block it stands on.
  for (const s of [-1, 1]) solid.push(limb(HULL.map(([y, w]) => [s * w, y, RIM_Z, 0.13] as const), TEAL, 5));
  for (const i of [1, 3, 4]) trim.push(...as(Surface.wood, limb([-1, 1].flatMap((s) => (s < 0 ? [0, 2, 4] : [2, 0]).map((j) => { const [x, y, z] = onHull(i, j, s); return [x * 0.93, y, z * 0.95, 0.075] as const; })), 0xf0c894, 4)));
  solid.push(...as(Surface.wood, limb(HULL.map(([y, , d]) => [0, y, RIM_Z - d - 0.03, 0.13] as const), p.woodDark, 5), standing(box(2.5, 0.22, 1.7, p.woodDark, 0, 0, RIM_Z - 0.35))));
  // Its seats are the shelves: the paints on one, the name on the edge of the other, the lamp over it.
  for (const [y, w, d] of [[2.1, 1.42, 0.8], [3.05, 1.28, 0.7]] as const) solid.push(...as(Surface.wood, box(w * 2, 0.12, d, RAW, 0, y, RIM_Z - d / 2 + 0.08)));
  [TEAL, YELLOW, RED, BLUE].forEach((c, k) => trim.push(prism(0.2, 0.18, 0.4, 8, TIN, -0.82 + k * 0.55, 2.22, RIM_Z - 0.28), prism(0.215, 0.215, 0.13, 8, c, -0.82 + k * 0.55, 2.5, RIM_Z - 0.28)));
  solid.push(...as(Surface.wood, without(box(HUT_NAME.w + 0.14, HUT_NAME.h + 0.14, 0.12, p.woodDark, 0, HUT_NAME.y - HUT_NAME.h / 2 - 0.07, HUT_NAME.z - 0.08), 0, 0, -1)));
  trim.push(...lantern(0, 5.05, RIM_Z - 0.15, 0.4));
  // A pair of oars leaning on it.
  for (const [x, lean] of [[-1.66, 0.42], [-2.1, 0.36]] as const) solid.push(...as(Surface.wood, limb([[x - 0.2, 0, 0.35, 0.06], [x + lean * 0.78, 3.0, RIM_Z + 0.2, 0.06]], 0xe0b07a, 5)), limb([[x + lean * 0.76, 2.9, RIM_Z + 0.22, 0.08, 0.5], [x + lean * 0.86, 3.25, RIM_Z + 0.19, 0.19, 0.3], [x + lean, 4.0, RIM_Z + 0.12, 0.17, 0.3], [x + lean * 1.02, 4.08, RIM_Z + 0.12, 0.1, 0.3]], BLUE, 6));
  // The rowboat, keel up on two trestles, and the pot of its red.
  const [bx, by, bz] = BOAT;
  for (const x of [bx - 0.7, bx + 0.6]) {
    for (const s of [-1, 1]) solid.push(...as(Surface.wood, limb([[x, 0.66, bz + s * 0.2, 0.06], [x, 0, bz + s * 0.5, 0.06]], p.woodDark, 4)));
    solid.push(...as(Surface.wood, box(0.14, 0.12, 1.25, p.woodDark, x, 0.62, bz)));
  }
  for (const g of overturned(p, 0.42)) solid.push(g.translate(bx, by, bz));
  solid.push(standing(prism(0.23, 0.2, 0.42, 8, TIN, 0.95, 0, 2.25)), prism(0.2, 0.2, 0.03, 8, RED, 0.95, 0.42, 2.25));
  return { solid, trim };
}

/** A rowboat keel up, bow -x, red where x is past `wet`. */
function overturned(p: LookPalette, wet: number): BufferGeometry[] {
  const S: readonly P3[] = [[1.25, 0.5, 0.5], [0.7, 0.6, 0.62], [0.42, 0.62, 0.645], [0.15, 0.63, 0.66], [-0.2, 0.61, 0.65], [-0.6, 0.54, 0.61], [-1.05, 0.32, 0.46], [-1.45, 0.04, 0.2]];
  const E = [[1, 0], [0.92, 0.5], [0.5, 0.9], [0.06, 1]] as const;
  const ringOf = ([x, w, h]: P3): Vector3[] => [...E.map(([a, b]) => new Vector3(x, b * h, a * w)), ...[...E].reverse().map(([a, b]) => new Vector3(x, b * h, -a * w))];
  const out = as(Surface.wood, skin(S.map(ringOf), (q) => (q.x > (q.y > 0.35 ? wet : wet - 0.35) ? RED : q.y > 0.35 ? RAW : 0xecc08a)), limb(S.map(([x, , h]) => [x, h + 0.02, 0, 0.07] as const), p.woodDark, 4));
  for (const s of [-1, 1]) out.push(...as(Surface.wood, limb(S.map(([x, w]) => [x, 0.025, s * (w + 0.02), 0.06] as const), CREAM, 4)));
  return out;
}

/** The box that keeps a kid off the apprentice. */
export const PAINTER_GUARD = { at: [STAND.x, 1.4, STAND.z], size: [0.9, 2.8, 0.9] } as const;

/** The apprentice: body, head, both arms with the brush. */
export const painterParts = (): Part[] =>
  workerParts(apprenticeBuilder([-0.25, 1.4, 1.55]), new Matrix4().makeRotationY(STAND.turn).setPosition(STAND.x, 0, STAND.z));

/** Seconds of brushing, of the rest after it, and of one stroke there and back. */
const BRUSH = { work: 9.6, rest: 3.4, stroke: 1.6 } as const;

/** Strokes along the hull, then a rest with the brush off the paint; a kid who comes is looked at first. */
export function painterDrive(): Drive {
  const watch = new Watch();
  let clock = 0;
  return (rig, _, dt, works) => {
    watch.step(works.kid, STAND.x, STAND.z, STAND.turn, dt);
    clock += dt * (1 - watch.look);
    const s = clock % (BRUSH.work + BRUSH.rest);
    const on = ease(s / 0.5) * ease((BRUSH.work - s) / 0.5);
    const stroke = Math.sin((s / BRUSH.stroke) * 2 * Math.PI) * on;
    const up = Math.max(1 - on, watch.look);
    rig.pose(1, -0.05 + stroke * 0.04 + (watch.yaw + 0.05) * watch.look, 0.16 - 0.1 * watch.look - 0.06 * (1 - on), 0.05);
    rig.pose(2, Math.sin(s * 0.8) * 0.1 * on, -0.07 * up, 0, stroke * 0.12);
  };
}

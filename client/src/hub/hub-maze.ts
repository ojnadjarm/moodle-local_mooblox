import { Color, IcosahedronGeometry, Vector3, type BufferGeometry } from 'three';
import { alternate, bakeAo, facet, prism, without } from '../world/landmarks/shapes';
import { block, limb, loft, painted, plate, skin, tag, type Paint } from '../world/loft';
import type { LookPalette } from '../world/look';
import { PropColour } from '../world/props/prop-shapes';
import { seededRandom } from '../world/random';
import { Surface } from '../world/surfaces';
import type { UV } from './hub-island-plan';

/** The hedge maze: two rings of clipped hedge round a third, a dragon of hedge curled round its treasure. Bearings (degrees) off the harbour axis, + to the right. */

/** A run of hedge at radius `r` from bearing `from` to `to`, or straight out at bearing `at` between two radii. */
type Run = { readonly r: number; readonly from: number; readonly to: number } | { readonly at: number; readonly r0: number; readonly r1: number };

/** Half a hedge's thickness, its height, and how high what stops the kid stands: over a jump, under the camera. */
export const HEDGE = { half: 0.3, h: 1.45, stop: 1.75 } as const;
/** The rings' radii, and the ways through them: two gates to the walk in the outer ring, one way through the middle ring, one between the dragon's head and tail. */
export const RINGS = { outer: 7.3, middle: 5, dragon: 2.6 } as const;
export const GATES = [45, 123] as const;
/** Flagstones from each gate to the walk. */
const STONES = [1, 3] as const;
export const WAYS = { middle: 252, dragon: 60 } as const;
/** Half a way's width in degrees at radius `r`, `w` metres wide. */
const half = (r: number, w: number): number => ((w / 2 / r) * 180) / Math.PI;
const [G, M, D] = [half(RINGS.outer, 1.9), half(RINGS.middle, 1.9), half(RINGS.dragon, 1.7)];

const RUNS: readonly Run[] = [
  { r: RINGS.outer, from: GATES[0] + G, to: GATES[1] - G },
  { r: RINGS.outer, from: GATES[1] + G, to: GATES[0] - G + 360 },
  { r: RINGS.middle, from: WAYS.middle + M, to: WAYS.middle - M + 360 },
  // Between the gates, and the one dead end.
  { at: 84, r0: RINGS.middle + 0.25, r1: RINGS.outer - 0.25 },
  { at: 158, r0: RINGS.dragon + 0.3, r1: RINGS.middle - 0.25 },
];
/** The dragon from its shoulders to the tip of its tail, and how thick and high it is on the way. */
const DRAGON = { from: WAYS.dragon + D, to: WAYS.dragon - D + 360 } as const;
const BODY: readonly (readonly [t: number, half: number, h: number])[] = [[0, 0.3, 1.5], [0.05, 0.4, 1.62], [0.14, 0.46, 1.66], [0.3, 0.44, 1.52], [0.42, 0.4, 1.42], [0.56, 0.44, 1.5], [0.68, 0.36, 1.4], [0.82, 0.27, 1.26], [0.94, 0.2, 1.16], [1, 0.12, 1.2]];

const GREEN = [0xacd968, 0x86ca5c, 0x62b757, 0x46a05c] as const;
const SCALE = [0x9fdca0, 0x5fc08a, 0x3fa57c, 0x2f8a6e] as const;
const SUN = new Vector3(0.35, 0.85, 0.4).normalize();
const lit = (tones: readonly number[]) => (_: Vector3, n: Vector3): number => tones[n.dot(SUN) > 0.72 ? 0 : n.dot(SUN) > 0.2 ? 1 : n.dot(SUN) > -0.35 ? 2 : 3]!;

/** The point at bearing `deg`, `r` m out, in the maze's own frame (x to the right, z out to sea). */
const polar = (deg: number, r: number): Vector3 => new Vector3(Math.sin((deg * Math.PI) / 180) * r, 0, Math.cos((deg * Math.PI) / 180) * r);

/** Points along a run about `step` m apart. */
function line(run: Run, step: number): Vector3[] {
  const len = 'at' in run ? run.r1 - run.r0 : ((run.to - run.from) * Math.PI * run.r) / 180;
  const n = Math.max(1, Math.round(len / step));
  return Array.from({ length: n + 1 }, (_, i) => ('at' in run ? polar(run.at, run.r0 + (len * i) / n) : polar(run.from + ((run.to - run.from) * i) / n, run.r)));
}

/** A hedge along `at`, its outline `cut` ([across in half widths, up in heights]) at each point `size` thick and high. */
function hedge(at: readonly Vector3[], cut: readonly (readonly [number, number])[], size: (t: number) => readonly [number, number], paint: Paint): BufferGeometry {
  const side = new Vector3();
  return without(skin(at.map((p, i) => {
    side.subVectors(at[Math.min(at.length - 1, i + 1)]!, at[Math.max(0, i - 1)]!).normalize();
    const [w, h] = size(i / (at.length - 1));
    return cut.map(([x, y]) => new Vector3(p.x + side.z * x * w, y * h, p.z - side.x * x * w));
  }), paint), 0, -1, 0);
}
const CLIPPED = [[-0.94, 0], [-1.08, 0.6], [-0.7, 1], [0.7, 1], [1.08, 0.6], [0.94, 0]] as const;
const PLAIN = [[-1, 0], [-0.9, 1], [0.9, 1], [1, 0]] as const;
const ROUND = [[-0.9, 0], [-1.1, 0.45], [-0.72, 0.86], [0, 1], [0.72, 0.86], [1.1, 0.45], [0.9, 0]] as const;

/** The dragon's thickness and height `t` of the way down its body. */
function body(t: number): readonly [number, number] {
  const k = Math.max(1, BODY.findIndex(([at]) => at >= t));
  const [[a, w, h], [b, q, g]] = [BODY[k - 1]!, BODY[k]!];
  const f = (t - a) / (b - a);
  return [w + (q - w) * f, h + (g - h) * f];
}

/** Leaves on a hedge's faces, a folded one here and there, so that it is a hedge and not a wall. */
function leaves(g: BufferGeometry, tones: readonly number[], seed: number, each: number): BufferGeometry {
  const random = seededRandom(seed);
  const [pos, col, hue]: [number[], number[], Color] = [[], [], new Color()];
  const [p, n] = [g.getAttribute('position'), g.getAttribute('normal')];
  const [a, b, c, out, down, across, at] = Array.from({ length: 7 }, () => new Vector3()) as [Vector3, Vector3, Vector3, Vector3, Vector3, Vector3, Vector3];
  for (let i = 0; i < p.count; i += 3) for (let k = 0; k < each; k++) {
    a.fromBufferAttribute(p, i), b.fromBufferAttribute(p, i + 1), c.fromBufferAttribute(p, i + 2), out.fromBufferAttribute(n, i);
    let [s, t] = [random(), random()];
    if (s + t > 1) [s, t] = [1 - s, 1 - t];
    at.copy(a).addScaledVector(b.sub(a), s).addScaledVector(c.sub(a), t);
    if (at.y < 0.25) continue;
    across.set(out.z, 0, -out.x);
    if (across.lengthSq() < 0.1) across.set(Math.cos(s * 40), 0, Math.sin(s * 40));
    across.normalize();
    down.crossVectors(across, out);
    if (down.y > 0) down.negate();
    const l = 0.17 + random() * 0.1;
    hue.set(tones[Math.floor(random() * 3)]!);
    const tip = at.clone().addScaledVector(down, l).addScaledVector(out, 0.1);
    for (const w of [-1, 1]) {
      const edge = at.clone().addScaledVector(across, w * l * 0.42).addScaledVector(down, l * 0.35).addScaledVector(out, 0.05);
      const root = at.clone().addScaledVector(out, 0.02);
      const flip = edge.clone().sub(root).cross(tip.clone().sub(root)).dot(out) < 0;
      for (const q of flip ? [root, tip, edge] : [root, edge, tip]) pos.push(q.x, q.y, q.z), col.push(hue.r, hue.g, hue.b);
    }
  }
  return tag(painted(pos, col), Surface.foliage);
}

/** The maze in its own frame. `near`: the clipped hedges close by; `loose`: their leaves; `far`: the hedges far off and what throws their shadow; `floor`: gravel and the heart's paving; `solid`: the treasure's steps; `stops`: what the kid and the camera meet. */
export interface MazeParts {
  readonly near: BufferGeometry[];
  readonly loose: BufferGeometry[];
  readonly far: BufferGeometry[];
  readonly floor: BufferGeometry[];
  readonly solid: BufferGeometry[];
  readonly stops: BufferGeometry[];
}

/** The top of the treasure's steps (m). */
export const HEART = 0.34;

export function mazeParts(p: LookPalette): MazeParts {
  const [near, loose, far, stops]: [BufferGeometry[], BufferGeometry[], BufferGeometry[], BufferGeometry[]] = [[], [], [], []];
  const random = seededRandom(0x3a2e);
  const leaf = (g: BufferGeometry): BufferGeometry => bakeAo(tag(g, Surface.foliage), 0, 0.8, 0.35);
  const stop = (at: readonly Vector3[], size: (t: number) => number): void => void stops.push(hedge(at, [[-1, 0], [-1, 1], [1, 1], [1, 0]], (t) => [size(t), HEDGE.stop], 0));
  RUNS.forEach((run, k) => {
    const [fine, plain] = [line(run, 0.85), line(run, 2.6)];
    const g = hedge(fine, CLIPPED, () => [HEDGE.half * (0.94 + random() * 0.14), HEDGE.h * (0.98 + random() * 0.05)], lit(GREEN));
    near.push(leaf(g));
    loose.push(leaves(g, GREEN, 77 + k, 1));
    far.push(leaf(hedge(plain, PLAIN, () => [HEDGE.half, HEDGE.h], lit(GREEN))));
    stop(line(run, 1.6), () => HEDGE.half);
    // A clipped ball at either side of every way through: where one stands, there is a way.
    if (!('at' in run)) for (const q of [fine[0]!, fine[fine.length - 1]!]) for (const [list, detail] of [[near, 1], [far, 0]] as const) {
      const ball = facet(new IcosahedronGeometry(0.46, detail), 0, q.x, HEDGE.h + 0.3, q.z);
      list.push(leaf(shaded(ball, GREEN)));
    }
  });

  // The dragon: its back a row of clipped points, its tail's end a leaf, its head up beside the way in.
  const run = { r: RINGS.dragon, ...DRAGON };
  const g = hedge(line(run, 0.55), ROUND, body, lit(SCALE));
  near.push(leaf(g));
  loose.push(leaves(g, SCALE, 99, 1));
  far.push(leaf(hedge(line(run, 2.2), PLAIN, body, lit(SCALE))));
  stop(line(run, 1.1), (t) => Math.max(0.22, body(t)[0]));
  for (let k = 0; k < 19; k++) {
    const t = 0.03 + k * 0.049;
    const [deg, tall] = [DRAGON.from + (DRAGON.to - DRAGON.from) * t, 0.42 - 0.24 * t];
    const [a, b, tip] = [polar(deg - 4.4, RINGS.dragon), polar(deg + 4.4, RINGS.dragon), polar(deg + 4, RINGS.dragon)];
    const y = body(t)[1] - 0.06;
    near.push(leaf(plate([[a.x, y, a.z], [b.x, y, b.z], [tip.x, y + tall, tip.z]], 0.16, lit([GREEN[0], GREEN[0], GREEN[1], GREEN[1]]))));
  }
  const tail = polar(DRAGON.to + 1, RINGS.dragon);
  near.push(leaf(plate([[0, 1.05, 0], [0.3, 1.42, 0.02], [0, 1.95, 0.06], [-0.3, 1.42, 0.02]], 0.14, lit([GREEN[0], GREEN[1], GREEN[1], GREEN[2]])).rotateY(0.5).translate(tail.x, 0, tail.z)));
  const neck = polar(DRAGON.from, RINGS.dragon);
  const turn = ((DRAGON.from - 62) * Math.PI) / 180;
  for (const [list, parts] of [[near, head()], [far, [leaf(block(0.6, 0.6, 1.0, SCALE[1], 0, 1.75, 0.2))]]] as const) list.push(...parts.map((x) => x.rotateY(turn).translate(neck.x, 0, neck.z)));

  // Gravel between the hedges; the heart is paved, two steps up to the treasure.
  const floor = [tag(without(prism(RINGS.outer, RINGS.outer, 0.05, 40, p.sand, 0, -0.01), 0, -1, 0), Surface.sand), tag(alternate(without(prism(2.3, 2.3, 0.05, 12, p.trim, 0, 0.005), 0, -1, 0), p.trimShade, 1), Surface.rock)];
  GATES.forEach((deg, i) => Array.from({ length: STONES[i]! }, (_, k) => {
    const q = polar(deg + (k % 2 ? 2 : -2), RINGS.outer + 0.75 + k * 0.95);
    floor.push(tag(without(block(1.45 - (k % 2) * 0.15, 0.08, 0.8, k % 2 ? p.trimShade : p.trim, 0, 0.01, 0).rotateY((deg * Math.PI) / 180), 0, -1, 0).translate(q.x, 0, q.z), Surface.rock));
  }));
  const solid = [[0.95, 0.86, 0.17, p.trimShade, 0], [0.72, 0.66, 0.17, p.trim, HEART / 2]].map(([r0, r1, h, colour, y]) => tag(without(prism(r1!, r0!, h!, 8, colour!, 0, y!), 0, -1, 0), Surface.rock));
  return { near, loose, far, floor, solid, stops };
}

/** `g` in the tones the sun gives its faces. */
function shaded(g: BufferGeometry, tones: readonly number[]): BufferGeometry {
  const [n, col, at, hue] = [g.getAttribute('normal'), g.getAttribute('color'), new Vector3(), new Color()];
  for (let i = 0; i < n.count; i++) {
    hue.set(lit(tones)(at, at.fromBufferAttribute(n, i)));
    col.setXYZ(i, hue.r, hue.g, hue.b);
  }
  return g;
}

/** The hedge dragon's head, looking along +z from the end of its neck: wide awake, horns of bare twig. */
function head(): BufferGeometry[] {
  const hide = lit(SCALE);
  const out = [
    loft([{ z: -0.42, y: 1.45, w: 0.3, h: 0.34 }, { z: -0.12, y: 1.86, w: 0.38, h: 0.34 }, { z: 0.24, y: 1.92, w: 0.36, h: 0.29 }, { z: 0.42, y: 1.84, w: 0.26, h: 0.2 }, { z: 0.74, y: 1.78, w: 0.24, h: 0.17 }, { z: 0.86, y: 1.76, w: 0.17, h: 0.12 }], hide),
    ...[-1, 1].flatMap((s) => [
      // Brow, cheek leaves and nostrils.
      plate([[s * 0.14, 2.14, 0.4], [s * 0.4, 2.1, 0.3], [s * 0.42, 2.24, -0.05], [s * 0.18, 2.24, 0]], 0.1, SCALE[0]),
      plate([[s * 0.34, 1.7, 0.05], [s * 0.74, 1.95, -0.38], [s * 0.36, 1.95, -0.2]], 0.09, GREEN[1]),
      facet(new IcosahedronGeometry(0.07, 0), GREEN[0], s * 0.12, 1.94, 0.76),
    ]),
  ].map((g) => bakeAo(tag(g, Surface.foliage), 0.9, 0.6, 0.2));
  for (const s of [-1, 1]) {
    out.push(tag(limb([[s * 0.17, 2.14, -0.1, 0.085], [s * 0.3, 2.42, -0.3, 0.06], [s * 0.28, 2.66, -0.62, 0.02]], 0x9a6a4e, 5), Surface.bark));
    out.push(facet(new IcosahedronGeometry(0.115, 0), PropColour.sun, s * 0.33, 2.02, 0.26), facet(new IcosahedronGeometry(0.055, 0), 0x2b2f3a, s * 0.39, 2.02, 0.34));
  }
  return out.map((g) => (g.getAttribute('surface') ? g : tag(g, Surface.metal)));
}

/** Discs a walker keeps out of, in the maze's own frame: along every hedge, and the treasure. */
export function mazeDiscs(): (UV & { r: number })[] {
  const at = [...RUNS, { r: RINGS.dragon, ...DRAGON }].flatMap((run) => line(run, 0.5));
  return [...at.map((q) => ({ u: q.z, v: q.x, r: 0.1 })), { u: 0, v: 0, r: 0.65 }];
}


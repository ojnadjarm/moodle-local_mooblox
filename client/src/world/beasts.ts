import { BufferAttribute, BufferGeometry, Color, IcosahedronGeometry, Vector3 } from 'three';
import { BEAST_LOOK, BEAST_TURN } from './land-plan';
import { bakeAo } from './landmarks/shapes';
import { seededRandom } from './random';
import { Surface } from './surfaces';
import { block, join, limb, loft, painted, plate, tag, type Paint } from './loft';

export type BeastKind = 'fox' | 'owl' | 'bear' | 'dragon' | 'whale';

const CREAM = 0xf4e6cc;
const GRASS = 0xa1c270;
const MOSS = 0x71a35f;
const INK = 0x3b3346;

/** What a beast is cut from: lit rock, shaded rock, its pale parts. */
interface Rock {
  readonly hi: number;
  readonly lo: number;
  readonly pale: number;
}
const ROCK: Readonly<Record<BeastKind, Rock>> = {
  fox: { hi: 0xf0a468, lo: 0xc97a4c, pale: CREAM },
  owl: { hi: 0xb9a8cf, lo: 0x8d7dab, pale: CREAM },
  bear: { hi: 0xc09a78, lo: 0x94705a, pale: 0xe6cfa8 },
  dragon: { hi: 0x7fc0a4, lo: 0x4f9483, pale: 0xf0e0b0 },
  whale: { hi: 0x8fb0d8, lo: 0x6488b8, pale: CREAM },
};

/** A beast's stone, and the flat of its back where the island's landmark stands (`r`: how wide it may be). */
export interface Beast {
  readonly stone: BufferGeometry;
  readonly back: { readonly x: number; readonly y: number; readonly z: number; readonly r: number };
}

/** Rock from its face's height and tilt: moss where rain lies, darker below. */
const cut = (r: Rock, top: number, moss = true): ((p: Vector3, n: Vector3) => number) => (p, n) => (moss && n.y > 0.8 && p.y > top * 0.45 ? (p.x * 3.1 + p.z * 2.3) % 2 < 1 ? MOSS : GRASS : n.y < -0.2 || p.y < top * 0.22 ? r.lo : r.hi);

/** Two eyes asleep on a face at `z`: an arc of three stones each. */
function lids(x: number, y: number, z: number, s: number): BufferGeometry[] {
  return [-1, 1].flatMap((k) =>
    ([[-0.7, 0.18, -0.25, -0.12], [-0.25, -0.12, 0.25, -0.12], [0.25, -0.12, 0.7, 0.18]] as const).map(([a, b, c, d]) =>
      plate([[k * x + a * s, y + b * s + 0.14, z], [k * x + a * s, y + b * s - 0.14, z], [k * x + c * s, y + d * s - 0.14, z], [k * x + c * s, y + d * s + 0.14, z]], 0.2, INK)));
}

/** The long lying body: chest at +z, rump at -z, its back cut flat for the landmark; seen from +x, so only that side has its legs. */
function lying(r: Rock, w: number, h: number): BufferGeometry[] {
  return [
    loft([
      { z: -9.6, y: h * 0.34, w: w * 0.55, h: h * 0.42 }, { z: -8, y: h * 0.46, w: w * 0.95, h: h * 0.56 }, { z: -4.4, y: h * 0.48, w: w, h: h * 0.52, c: 0.3 },
      { z: -1.2, y: h * 0.48, w: w * 0.92, h: h * 0.52, c: 0.3 }, { z: 1.2, y: h * 0.56, w: w * 0.8, h: h * 0.62 }, { z: 2.8, y: h * 0.6, w: w * 0.6, h: h * 0.56 }, { z: 3.6, y: h * 0.5, w: w * 0.4, h: h * 0.36 },
    ], cut(r, h)),
    loft([{ x: w * 0.9, z: -8.2, y: 1.4, w: 0.9, h: 1.4 }, { x: w * 1.02, z: -6, y: 1.6, w: 1.2, h: 1.7 }, { x: w, z: -3.6, y: 0.9, w: 1.0, h: 0.95 }], cut(r, 3)),
  ];
}

/** A foreleg along the ground from the shoulder, its paw pale with three toes cut in. */
function foreleg(r: Rock, path: readonly (readonly [number, number, number, number])[]): BufferGeometry[] {
  const [x, y, z, k] = path.at(-1)!;
  const [px, , pz] = path.at(-2)!;
  const a = Math.atan2(x - px, z - pz);
  return [limb(path, (_, n) => (n.y < -0.2 ? r.lo : r.hi), 6), ...[-1, 0, 1].map((i) => block(k * 0.62, k * 1.05, k * 1.3, r.pale, i * k * 0.68, 0, k * 0.5 - Math.abs(i) * 0.18, 1.12).rotateY(a).translate(x, y - k * 0.2, z))];
}

/** A beast's sleeping face, built round its own middle, looking along +z. */
function face(kind: BeastKind, r: Rock): BufferGeometry[] {
  switch (kind) {
    case 'fox':
      return [
        loft([{ z: -1.6, y: 0.1, w: 1.6, h: 1.3 }, { z: -0.7, y: 0.2, w: 2.7, h: 1.9, c: 0.5 }, { z: 1.6, y: 0, w: 2.3, h: 1.5, c: 0.5 }, { z: 1.95, y: -0.05, w: 1.95, h: 1.25 }, { z: 2.15, y: -0.5, w: 1.0, h: 0.75 }, { z: 4.0, y: -0.75, w: 0.55, h: 0.45 }], (p, n) => ((p.y < -0.35 && n.y < 0.6) || (Math.abs(p.x) > 1.6 && p.z > 0.6 && p.y < 0.1) ? r.pale : n.y > 0.86 && p.z < 0.6 ? MOSS : r.hi)),
        block(0.9, 0.6, 0.5, INK, 0, -0.5, 4.0),
        ...[-1, 1].flatMap((s) => [plate([[s * 0.55, 1.5, -0.2], [s * 2.6, 1.0, -0.3], [s * 2.15, 4.7, -0.6]], 0.7, r.hi), plate([[s * 0.95, 1.7, 0.2], [s * 2.2, 1.4, 0.15], [s * 1.95, 3.6, -0.1]], 0.3, r.pale), plate([[s * 1.98, 3.4, -0.5], [s * 2.36, 3.3, -0.5], [s * 2.18, 4.85, -0.62]], 0.78, INK)]),
        ...lids(1.2, 0.35, 2.06, 0.85),
      ];
    case 'bear':
      return [
        loft([{ z: -1.8, y: 0, w: 1.8, h: 1.6 }, { z: -0.8, y: 0.1, w: 2.9, h: 2.4, c: 0.5 }, { z: 1.2, y: 0, w: 2.7, h: 2.2, c: 0.5 }, { z: 1.9, y: -0.2, w: 1.9, h: 1.5 }], (_, n) => (n.y > 0.8 ? MOSS : r.hi)),
        loft([{ z: 1.6, y: -0.7, w: 1.4, h: 1.0 }, { z: 3.1, y: -0.85, w: 1.0, h: 0.7 }], r.pale), block(1.1, 0.7, 0.4, INK, 0, -0.4, 3.1),
        ...[-1, 1].flatMap((s) => [loft([{ x: s * 2.2, z: -0.8, y: 2.1, w: 1.0, h: 1.0, c: 0.6 }, { x: s * 2.2, z: 0.1, y: 2.1, w: 0.9, h: 0.9, c: 0.6 }], r.hi), plate([[s * 2.2, 1.55, 0.12], [s * 2.2 + 0.52, 2.0, 0.12], [s * 2.2 + 0.3, 2.62, 0.12], [s * 2.2 - 0.3, 2.62, 0.12], [s * 2.2 - 0.52, 2.0, 0.12]], 0.24, r.pale)]),
        ...lids(1.3, 0.55, 2.0, 0.85),
      ];
    case 'dragon':
      return [
        loft([{ z: -1.4, y: 0.2, w: 1.3, h: 1.1 }, { z: -0.4, y: 0.3, w: 1.9, h: 1.5 }, { z: 1.2, y: 0, w: 1.6, h: 1.1 }, { z: 3.6, y: -0.35, w: 1.15, h: 0.75 }, { z: 4.0, y: -0.35, w: 0.8, h: 0.5 }], (_, n) => (n.y < -0.3 ? r.pale : r.hi)),
        ...[-1, 1].flatMap((s) => [limb([[s * 1.1, 1.3, -0.6, 0.45], [s * 1.7, 2.6, -1.5, 0.32], [s * 1.6, 3.9, -1.8, 0.06]], r.pale, 5), block(0.3, 0.25, 0.3, INK, s * 0.5, 0.35, 3.7), plate([[s * 1.6, 0.6, -0.6], [s * 3.1, 1.3, -1.6], [s * 1.7, -0.5, -1.0]], 0.3, r.lo)]),
        ...[-1, 1].map((s) => block(1.2, 0.95, 1.1, r.hi, s * 0.95, 1.35, 0.75, 1.1)),
        ...lids(0.95, 1.38, 1.38, 0.75),
      ];
    case 'owl':
      return [
        loft([{ z: -2.2, y: 0, w: 2.2, h: 1.7 }, { z: -1.2, y: 0.1, w: 3.1, h: 2.3, c: 0.5 }, { z: 1.2, y: 0.1, w: 3.0, h: 2.2, c: 0.5 }, { z: 2.0, y: 0, w: 2.4, h: 1.7 }], (_, n) => (n.y > 0.8 ? MOSS : r.hi)),
        ...[-1, 1].flatMap((s) => [loft([{ x: s * 1.2, z: 1.8, y: 0.1, w: 1.25, h: 1.35, c: 0.6 }, { x: s * 1.2, z: 2.25, y: 0.1, w: 1.1, h: 1.2, c: 0.6 }], r.pale), plate([[s * 1.0, 1.9, 0.6], [s * 3.0, 1.5, 0.2], [s * 2.9, 4.0, -0.2]], 0.8, r.lo)]),
        loft([{ z: 2.0, y: -0.3, w: 0.55, h: 0.8 }, { z: 3.0, y: -0.8, w: 0.16, h: 0.3 }], 0xf2b14a),
        ...lids(1.25, 0.1, 2.36, 0.85),
      ];
    case 'whale':
      return whaleFace(r);
  }
}

/** One pleat of the whale's throat, wrapped round its chin. */
function pleat(r: Rock, y: number, out: number, k: number): BufferGeometry {
  const w = 4.7 + out;
  const ring = limb([[-w, y, -6.4, k * 0.8], [-w, y, -1.6, k], [-w * 0.93, y, 1.6, k], [-w * 0.62, y, 3.3, k], [0, y, 3.9 + out, k], [w * 0.62, y, 3.3, k], [w * 0.93, y, 1.6, k], [w, y, -1.6, k], [w, y, -6.4, k * 0.8]], y % 1.24 < 0.6 ? r.pale : 0xdcc9a6, 5);
  // The side against the head is never seen.
  return only(ring, (a, b, c) => {
    const n = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    return n.x * a.x + n.z * Math.max(0, a.z) > -0.3 * Math.hypot(a.x, Math.max(0, a.z));
  });
}

/** A great blunt head on a throat of pleats that wraps round the chin, an eye shut at each corner of the smile. */
function whaleFace(r: Rock): BufferGeometry[] {
  return [
    loft([{ z: -5, y: 0.4, w: 4.7, h: 3.0, c: 0.5 }, { z: -1.6, y: 0.5, w: 4.6, h: 3.0, c: 0.5 }, { z: 1.4, y: 0.35, w: 4.3, h: 2.7, c: 0.5 }, { z: 2.8, y: 0.15, w: 3.8, h: 2.2, c: 0.5 }, { z: 3.25, y: 0, w: 3.3, h: 1.75, c: 0.5 }], (p, n) => (n.y > 0.8 && p.z < -1.6 ? MOSS : r.hi)),
    ...[[-2.15, -0.35, 0.62], [-1.5, 0.05, 0.66], [-0.85, 0.12, 0.62]].map(([y, out, k]) => pleat(r, y!, out!, k!)),
    ...lids(2.1, 1.15, 3.2, 1.2),
    ...([[-1.1, 2.75, 1.7], [0.1, 2.6, 2.1], [1.0, 2.9, 1.3]] as const).map(([x, y, z], i) => block(0.7 - i * 0.12, 0.45, 0.7 - i * 0.12, r.pale, x, y, z, 1.3)),
  ];
}

/** A beast's face alone, about 1.6 m wide: the port's carved posts. */
export function beastHead(kind: BeastKind): BufferGeometry {
  const k = kind === 'whale' ? 0.2 : 0.29;
  let head = heads.get(kind);
  if (!head) heads.set(kind, (head = tag(join(face(kind, ROCK[kind])).scale(k, k, k), Surface.rock)));
  return head.clone();
}
const heads = new Map<BeastKind, BufferGeometry>();

/** Where a sitting beast's head goes (m over its seat, m forward, size), and its eyes on it: aside, up, forward, radius, in the head's own frame. */
export const SITTING: Readonly<Record<BeastKind, { readonly y: number; readonly z: number; readonly size: number; readonly eye: readonly [number, number, number, number] }>> = {
  fox: { y: 3.9, z: 0.3, size: 1, eye: [1.2, 0.42, 2.18, 0.66] },
  bear: { y: 4.3, z: 0.2, size: 1, eye: [1.3, 0.62, 2.12, 0.66] },
  dragon: { y: 4.6, z: 0.1, size: 1.12, eye: [0.95, 1.46, 1.5, 0.56] },
  owl: { y: 4.3, z: 0.3, size: 1, eye: [1.25, 0.16, 2.5, 0.92] },
  whale: { y: 3.5, z: 0.5, size: 0.68, eye: [2.1, 1.25, 3.34, 0.9] },
};

/** A stone beast asleep sitting up, looking along +z from its seat at y 0, what it guards held between its paws at z 3.4. */
export function sittingBeast(kind: BeastKind): BufferGeometry {
  const r = ROCK[kind];
  const at = SITTING[kind];
  const sides = [-1, 1] as const;
  const breast: Paint = (p, n) => (n.z > 0.55 && Math.abs(p.x) < 1.5 ? r.pale : n.y < -0.1 || p.y < 0.5 ? r.lo : r.hi);
  const stone = [limb([[0, -0.1, -0.5, 2.75], [0, 1.3, -0.5, 2.6], [0, 2.6, -0.3, 2.0], [0, at.y - 0.4, 0, 1.4]], breast, 10)];
  const paws = (): BufferGeometry[] => sides.flatMap((s) => foreleg(r, [[s * 2.1, 2.2, 0.3, 0.95], [s * 2.3, 1.0, 1.7, 0.78], [s * 1.75, 0.5, 2.9, 0.62]]));
  if (kind === 'fox') stone.push(...paws(), limb([[-0.6, 0.8, -2.7, 0.55], [1.6, 0.75, -2.6, 0.8], [3.0, 0.7, -1.1, 0.95], [3.2, 0.6, 0.6, 0.8], [2.9, 0.45, 1.9, 0.2]], (p) => (p.z > 0.3 ? r.pale : r.hi), 6));
  else if (kind === 'bear') stone.push(...paws());
  else if (kind === 'dragon') {
    stone.push(...paws(), limb([[-0.4, 0.8, -2.6, 0.8], [-2.2, 0.6, -2.3, 0.7], [-3.4, 0.45, -0.5, 0.5], [-3.5, 0.35, 1.2, 0.1]], r.hi, 5));
    for (const s of sides) for (const [i, [a, b]] of [[[-2.9, 3.9], [-3.4, 1.9]], [[-3.4, 1.9], [-2.7, 0.3]]].entries()) stone.push(plate([[s * 1.5, 3.4, 0], [s * 2.8, a![1]! + 0.5, a![0]!], [s * 3.1, b![1]!, b![0]! + 0.4]], 0.3, i ? 0xd9c890 : r.pale));
    for (const [y, z] of [[4.0, -1.5], [2.7, -2.4], [1.4, -3.0]] as const) stone.push(plate([[0, y + 0.6, z + 0.5], [0, y + 0.8, z - 0.8], [0, y - 0.6, z]], 0.4, r.pale));
  } else if (kind === 'owl') {
    for (const [y, n] of [[2.7, 2], [1.8, 3], [0.9, 2]] as const) for (let i = 0; i < n; i++) stone.push(plate([[(i - (n - 1) / 2) * 1.0 - 0.45, y, 1.95 + (2.7 - y) * 0.12], [(i - (n - 1) / 2) * 1.0 + 0.45, y, 1.95 + (2.7 - y) * 0.12], [(i - (n - 1) / 2) * 1.0, y - 0.75, 2.15 + (2.7 - y) * 0.12]], 0.2, 0xcdb795));
    // Its wings come round the bowl, three long feathers each.
    for (const s of sides) stone.push(limb([[s * 2.0, 2.9, -0.4, 1.0, 0.7], [s * 2.8, 1.5, 0.9, 0.95, 0.7], [s * 2.0, 0.6, 2.9, 0.4, 0.7]], (_, n) => (n.y > 0.75 ? r.hi : r.lo), 6), ...[0, 1, 2].map((k) => plate([[s * (3.4 - k * 0.3), 1.7 - k * 0.35, 0.3 + k * 0.8], [s * (3.3 - k * 0.35), 1.4 - k * 0.3, 1.2 + k * 0.8], [s * (3.4 - k * 0.45), 0.15, 1.3 + k * 0.75]], 0.24, k % 2 ? r.pale : r.hi)));
  } else for (const s of sides) stone.push(limb([[s * 2.0, 1.9, 0, 0.9, 0.55], [s * 3.0, 1.0, 1.5, 0.95, 0.4], [s * 1.9, 0.4, 3.2, 0.35, 0.5]], (_, n) => (n.y > 0.5 ? r.hi : r.lo), 6));
  stone.push(...face(kind, r).map((g) => g.scale(at.size, at.size, at.size).translate(0, at.y, at.z)));
  return hewn(tag(join(stone), Surface.rock));
}

/** The stone beast asleep on an island's hill. */
export function beast(kind: BeastKind): Beast {
  const b = carved.get(kind) ?? carved.set(kind, carve(kind)).get(kind)!;
  return { ...b, stone: b.stone.clone() };
}
const carved = new Map<BeastKind, Beast>();

/** From the body to the face: a beast lies across the hill and looks at the bridge. */
const LOOK = BEAST_LOOK - BEAST_TURN;

function carve(kind: BeastKind): Beast {
  const r = ROCK[kind];
  const stone: BufferGeometry[] = [];
  let turn = LOOK + 0.25;
  let at = new Vector3(0, 5.5, 2.5);
  let back = { x: 0, y: 4.4, z: -4.6, r: 3.6 };
  /** The chest under a chin, turned with the face. */
  const bib = (w: number, h: number): void => {
    stone.push(loft([{ z: -1.4, y: -2.4, w: 1.6 * w, h: 1.8 * h }, { z: 1.2, y: -2.3, w: 1.9 * w, h: 1.7 * h }, { z: 2.0, y: -2.6, w: 1.2 * w, h: 1.2 * h }], (p, n) => (p.z > 0.4 ? r.pale : cut(r, 3, false)(p, n))).rotateY(turn).translate(at.x, at.y, at.z));
  };
  if (kind === 'fox') {
    stone.push(...lying(r, 4.2, 4.4));
    stone.push(limb([[3.0, 1.6, -9.2, 1.0], [4.9, 1.45, -8.1, 1.4], [5.8, 1.35, -5.0, 1.55], [5.9, 1.15, -1.8, 1.45], [5.4, 0.85, 0.8, 1.05], [4.9, 0.5, 2.6, 0.3]], (p, n) => (p.z > -2.2 ? r.pale : cut(r, 2)(p, n)), 7));
    bib(1, 1);
  } else if (kind === 'bear') {
    // One paw over the ball it fell asleep with.
    stone.push(...lying(r, 4.6, 4.8));
    back = { x: 0, y: 4.8, z: -4.6, r: 3.6 };
    at = new Vector3(0.2, 5.7, 2.6);
    bib(1.25, 1.1);
    stone.push(...foreleg(r, [[2.6, 2.4, 3.4, 1.35], [4.4, 1.3, 4.2, 1.2], [5.9, 0.85, 3.6, 0.95]]), ...foreleg(r, [[3.6, 2.7, 0.2, 1.4], [4.9, 2.8, -0.6, 1.1], [6.0, 2.75, -0.4, 0.9]]));
    stone.push(football(1.45).translate(5.9, 1.3, -0.4));
  } else if (kind === 'dragon') {
    stone.push(...lying(r, 3.9, 4.2));
    at = new Vector3(0.5, 7.3, 5.3);
    stone.push(limb([[0, 3.0, 1.6, 2.1], [0, 5.0, 3.8, 1.65], [0.2, 6.7, 4.8, 1.35]], cut(r, 9, false), 7));
    for (const [z, y, k] of [[2.9, 6.3, 1], [1.4, 5.0, 1.1], [-8.6, 4.1, 1.1], [-9.9, 2.9, 0.9]] as const) stone.push(plate([[0, y - 0.6, z + 0.9 * k], [0, y + 1.5 * k, z - 0.5 * k], [0, y - 0.6, z - 0.9 * k]], 0.5, r.pale));
    stone.push(limb([[2.6, 1.6, -9, 1.3], [4.6, 1.2, -9.3, 1.2], [6.3, 1.0, -7.4, 1.05], [6.8, 0.8, -5.0, 0.85], [6.7, 0.6, -2.4, 0.6], [6.3, 0.5, -0.6, 0.12]], cut(r, 2), 6));
    stone.push(plate([[6.7, 0.5, -1.4], [5.1, 0.6, 0.2], [6.0, 0.6, 1.6], [7.5, 0.6, 0.1]], 0.5, r.pale));
    // The near wing folded down its flank.
    const [shoulder, tips] = [[3.3, 4.6, 1.2], [[5.0, 0.5, 1.4], [5.9, 0.4, -1.2], [6.0, 0.4, -3.8], [5.2, 1.0, -6.6]]] as const;
    for (let i = 0; i < 3; i++) stone.push(plate([shoulder, tips[i]!, tips[i + 1]!], 0.35, i % 2 ? r.pale : 0xd9c890));
    for (const t of tips) stone.push(limb([[...shoulder, 0.34], [...t, 0.14]], r.lo, 4));
  } else if (kind === 'owl') {
    // Sitting up, one wing spread over the hill the library stands on.
    back = { x: 0, y: 3.45, z: -5.2, r: 4.4 };
    at = new Vector3(0, 7.0, 2.6);
    turn = LOOK;
    const chest: Paint = (p, n) => (n.z > 0.3 && Math.abs(p.x) < 2.6 && p.y < 6 ? r.pale : cut(r, 7)(p, n));
    stone.push(
      ...[
        loft([{ z: -2.6, y: 2.6, w: 2.6, h: 2.8 }, { z: -1.2, y: 3.4, w: 3.5, h: 3.6, c: 0.5 }, { z: 1.6, y: 3.2, w: 3.3, h: 3.4, c: 0.5 }, { z: 2.6, y: 2.8, w: 2.4, h: 2.6 }], chest),
        loft([{ x: -4.2, z: -2.6, y: 2.4, w: 0.6, h: 2.0 }, { x: -3.9, z: 0.4, y: 3.6, w: 0.8, h: 2.7 }, { x: -3.4, z: 2.0, y: 3.8, w: 0.5, h: 2.0 }], (_, n) => (n.y > 0.75 ? MOSS : r.lo)),
        ...[-1.5, 1.5].flatMap((x) => [-0.8, 0, 0.8].map((k) => block(0.6, 0.6, 1.8, 0xf2b14a, x + k, 0.3, 3.2))),
        // Rows of feathers down its chest.
        ...[[5.0, 3], [3.9, 2], [2.8, 3], [1.7, 2]].flatMap(([y, n]) => Array.from({ length: n! }, (_, i) => (i - (n! - 1) / 2) * 1.3).map((x) => plate([[x - 0.62, y!, 2.6], [x + 0.62, y!, 2.6], [x, y! - 1.0, 2.8]], 0.26, 0xcdb795))),
      ].map((g) => g.scale(0.92, 0.92, 0.92).rotateY(turn).translate(0, 0, at.z)),
      loft([{ z: -12, y: 1.0, w: 3.4, h: 1.2 }, { z: -10.2, y: 1.6, w: 5.2, h: 1.8, c: 0.24 }, { z: -0.4, y: 1.7, w: 4.8, h: 1.7, c: 0.24 }], cut(r, 3.4)),
    );
    const feather = (z: number, y: number, long: number, colour: number): BufferGeometry =>
      plate([[4.5, y, z + 0.76], [5.3 + long * 0.35, y - long * 0.8, z + 0.1], [5.5 + long * 0.35, y - long, z - 0.6], [5.3 + long * 0.35, y - long * 0.8, z - 1.1], [4.5, y, z - 0.76]], 0.3, colour);
    for (let i = 0; i < 7; i++) stone.push(feather(-1.4 - i * 1.4, 3.0, 2.5 - Math.abs(i - 2) * 0.12, i % 2 ? r.lo : r.hi));
    for (let i = 0; i < 6; i++) stone.push(feather(-2 - i * 1.45, 3.5, 1.35, i % 2 ? 0xcbbcdd : r.pale));
  } else {
    // Asleep half sunk in the lawn, its flukes up behind the light.
    back = { x: 0, y: 5.25, z: -1.7, r: 3.3 };
    at = new Vector3(0, 3.8, 4.0);
    turn = 0.55;
    const flank = (p: Vector3, n: Vector3): number => cut(r, 5)(p, n);
    stone.push(
      ...[-2.8, -3.4].map((y) => pleat(r, y, -0.55, 0.62).rotateY(turn).translate(at.x, at.y, at.z)),
      loft([{ z: -9, y: 1.3, w: 1.7, h: 1.4 }, { z: -6.8, y: 2.3, w: 4.0, h: 2.85, c: 0.24 }, { z: -4.4, y: 2.4, w: 4.4, h: 2.95, c: 0.24 }, { z: -0.4, y: 2.6, w: 4.7, h: 3.1 }], flank),
      limb([[0, 1.3, -8.4, 1.6], [0.6, 1.3, -10.4, 1.3], [1.9, 1.9, -11.8, 1.0], [2.8, 3.6, -12.2, 0.78], [3.1, 5.4, -12.0, 0.58], [3.1, 6.6, -11.8, 0.46]], (p, n) => (p.y > 2.4 && n.x > 0.4 ? r.pale : flank(p, n)), 6),
      ...[-1, 1].map((s) => plate([[3.1, 6.2, -11.8], [3.0, 7.2, -11.8 + s * 2.1], [2.6, 8.9, -11.8 + s * 3.8], [2.7, 9.0, -11.8 + s * 2.3], [3.0, 7.9, -11.8]], 0.6, r.hi)),
      plate([[4.5, 1.5, 2.4], [6.4, 0.9, 0.4], [7.3, 0.35, -2.7], [6.0, 0.4, -2.4], [4.5, 0.9, -0.6]], 0.7, r.lo),
    );
  }
  stone.push(...face(kind, r).map((g) => g.rotateY(turn).translate(at.x, at.y, at.z)));
  // The low whale lies further along the hill, its face past the nearest prop.
  if (kind === 'whale') stone.forEach((g) => g.translate(0, 0, 1.6));
  return { stone: bakeAo(hewn(aboveGround(tag(join(stone), Surface.rock))), 0, 3, 0.3), back };
}

/** A football of stone: the corners of an icosahedron are its dark patches. */
function football(r: number): BufferGeometry {
  const g = new IcosahedronGeometry(r, 2);
  const pos = g.getAttribute('position');
  // Its far side lies against the bear.
  const gold = (1 + Math.sqrt(5)) / 2;
  const corners = [1, -1].flatMap((a) => [gold, -gold].flatMap((b) => [new Vector3(0, a, b), new Vector3(a, b, 0), new Vector3(b, 0, a)]));
  const [p, q, c] = [new Vector3(), new Vector3(), new Color()];
  const [at, col]: [number[], number[]] = [[], []];
  for (let t = 0; t < pos.count; t += 3) {
    p.set(0, 0, 0);
    for (let i = 0; i < 3; i++) p.add(q.fromBufferAttribute(pos, t + i));
    if (p.x < -0.6 * r) continue;
    for (let i = 0; i < 3; i++) at.push(...q.fromBufferAttribute(pos, t + i).toArray());
    c.set(corners.some((k) => k.angleTo(p) < 0.3) ? INK : CREAM);
    for (let i = 0; i < 3; i++) col.push(c.r, c.g, c.b);
  }
  g.dispose();
  return painted(at, col);
}

/** Only the faces whose three corners pass `keep`. */
function only(g: BufferGeometry, keep: (a: Vector3, b: Vector3, c: Vector3) => boolean): BufferGeometry {
  const pos = g.getAttribute('position');
  const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
  const kept: number[] = [];
  for (let t = 0; t < pos.count; t += 3) if (keep(a.fromBufferAttribute(pos, t), b.fromBufferAttribute(pos, t + 1), c.fromBufferAttribute(pos, t + 2))) kept.push(t, t + 1, t + 2);
  const out = new BufferGeometry();
  for (const [name, a] of Object.entries(g.attributes)) out.setAttribute(name, new BufferAttribute(new Float32Array(kept.flatMap((i) => Array.from({ length: a.itemSize }, (_, k) => a.getComponent(i, k)))), a.itemSize));
  return out;
}

/** Without the faces that lie in the ground. */
const aboveGround = (g: BufferGeometry): BufferGeometry => only(g, (a, b, c) => Math.max(a.y, b.y, c.y) > 0.08);

/** Every face a slightly different cut of the same rock. */
function hewn(g: BufferGeometry): BufferGeometry {
  const col = g.getAttribute('color');
  const rand = seededRandom(77);
  for (let t = 0; t < col.count; t += 3) {
    const k = 0.93 + rand() * 0.14;
    for (let i = t; i < t + 3; i++) col.setXYZ(i, col.getX(i) * k, col.getY(i) * k, col.getZ(i) * k);
  }
  return g;
}

/** Ground cells (m) a standing beast's sides are sampled on, and the heights (m) that stop a walker. */
export const FEET = { cell: 1.2, r: 0.7, low: 0.45, high: 2.3 } as const;

/** The ground `skin` (in the world) stops a walker on: one circle per cell its faces cross at a kid's height, in the middle of what crosses. */
export function beastFeet(skin: BufferGeometry): { x: number; z: number; r: number }[] {
  const pos = skin.getAttribute('position');
  const [a, b, c, p] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  const cells = new Map<number, { x: number; z: number; n: number }>();
  for (let t = 0; t < pos.count; t += 3) {
    const [ya, yb, yc] = [pos.getY(t), pos.getY(t + 1), pos.getY(t + 2)];
    if (Math.min(ya, yb, yc) > FEET.high || Math.max(ya, yb, yc) < FEET.low) continue;
    a.fromBufferAttribute(pos, t);
    b.fromBufferAttribute(pos, t + 1);
    c.fromBufferAttribute(pos, t + 2);
    const n = Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / 0.5);
    for (let i = 0; i <= n; i++) {
      for (let j = 0; i + j <= n; j++) {
        p.copy(a).multiplyScalar(1 - (i + j) / n).addScaledVector(b, i / n).addScaledVector(c, j / n);
        if (p.y < FEET.low || p.y > FEET.high) continue;
        const key = Math.round(p.x / FEET.cell) * 0x100000 + Math.round(p.z / FEET.cell);
        let cell = cells.get(key);
        if (!cell) cells.set(key, (cell = { x: 0, z: 0, n: 0 }));
        cell.x += p.x;
        cell.z += p.z;
        cell.n++;
      }
    }
  }
  return [...cells.values()].map(({ x, z, n }) => ({ x: x / n, z: z / n, r: FEET.r }));
}

import { Vector3, type BufferGeometry } from 'three';
import { bakeAo } from './landmarks/shapes';
import { Surface } from './surfaces';
import { block, join, limb, loft, plate, tag, type Cut, type Paint } from './loft';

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

/** Rough: how the beast is doing: asleep, one eye on the kid, or awake. */
export type Mood = 'asleep' | 'peek' | 'awake';
export const MOOD: { now: Mood } = { now: 'asleep' };
const AMBER = 0xffc23c;
/** An open eye: a slanted almond, a slit in it and a glint. */
function eye(k: number, x: number, y: number, z: number, s: number, open: number): BufferGeometry[] {
  const at = (a: number, b: number): readonly [number, number, number] => [k * x + k * a * s, y + b * s, z];
  return [
    plate([at(-0.95, -0.28), at(-0.3, -0.5 * open - 0.12), at(0.5, -0.36 * open), at(1.05, 0.42 * open), at(0.3, 0.66 * open), at(-0.5, 0.36 * open)], 0.24, INK),
    plate([at(-0.72, -0.2), at(-0.25, -0.38 * open - 0.05), at(0.42, -0.24 * open), at(0.82, 0.3 * open), at(0.26, 0.48 * open), at(-0.4, 0.24 * open)], 0.34, AMBER),
    plate([at(-0.02, 0.42 * open), at(0.2, 0.05), at(0.02, -0.34 * open), at(-0.16, 0)], 0.42, INK),
  ];
}
/** The fox's eyes in its mood; the open ones are also drawn glowing. */
export function foxEyes(): BufferGeometry[] {
  if (MOOD.now === 'asleep') return lids(1.2, 0.35, 2.06, 0.85);
  if (MOOD.now === 'peek') return [...lids(1.2, 0.35, 2.06, 0.85).slice(0, 3), ...eye(1, 1.2, 0.35, 2.06, 0.85, 0.75)];
  return [-1, 1].flatMap((k) => {
    const oval = (w: number, h: number, dy: number, dx = 0): (readonly [number, number, number])[] => Array.from({ length: 9 }, (_, i) => (i / 9) * Math.PI * 2).map((a) => [k * (1.22 + dx) + Math.cos(a) * w, 0.42 + dy + Math.sin(a) * h + (Math.cos(a) * k > 0 ? 0.1 : -0.04), 2.06] as const);
    return [plate(oval(0.8, 0.62, 0), 0.24, INK), plate(oval(0.64, 0.48, 0), 0.34, AMBER), plate(oval(0.24, 0.42, 0.03), 0.46, INK), plate(oval(0.1, 0.13, 0.24, k * 0.14), 0.56, 0xffffff)];
  });
}
/** Where the fox's face sits on its body, and its turn. */
export const foxFace = (): { at: Vector3; turn: number } => (MOOD.now === 'awake' ? { at: new Vector3(0, 7.9, 3.0), turn: -0.1 } : { at: new Vector3(0, 6.2, 3.4), turn: 0.25 });
/** The tail of a fox that is up, as a path; the northern lights leave from its tip. */
export const FOX_TAIL = [[2.4, 1.8, -8.4, 1.0], [5.6, 2.2, -9.6, 1.5], [8.2, 4.6, -9.8, 1.95], [9.4, 8.2, -9.6, 2.15], [8.8, 11.8, -9.4, 1.9], [7.4, 14.6, -9.4, 1.25], [6.6, 17, -9.6, 0.12]] as const;

/** Two eyes asleep on a face at `z`: an arc of three stones each. */
function lids(x: number, y: number, z: number, s: number): BufferGeometry[] {
  return [-1, 1].flatMap((k) =>
    ([[-0.7, 0.18, -0.25, -0.12], [-0.25, -0.12, 0.25, -0.12], [0.25, -0.12, 0.7, 0.18]] as const).map(([a, b, c, d]) =>
      plate([[k * x + a * s, y + b * s + 0.14, z], [k * x + a * s, y + b * s - 0.14, z], [k * x + c * s, y + d * s - 0.14, z], [k * x + c * s, y + d * s + 0.14, z]], 0.2, INK)));
}

/** The long lying body: paws at +z, rump at -z, its back cut flat for the landmark. */
function lying(r: Rock, w: number, h: number): BufferGeometry[] {
  const paint = cut(r, h);
  const body: Cut[] = [
    { z: -9.6, y: h * 0.34, w: w * 0.55, h: h * 0.42 }, { z: -8, y: h * 0.46, w: w * 0.95, h: h * 0.56 }, { z: -4.4, y: h * 0.48, w: w, h: h * 0.52, c: 0.3 },
    { z: -1.2, y: h * 0.48, w: w * 0.92, h: h * 0.52, c: 0.3 }, { z: 1.2, y: h * 0.56, w: w * 0.8, h: h * 0.62 }, { z: 2.8, y: h * 0.6, w: w * 0.6, h: h * 0.56 }, { z: 3.6, y: h * 0.5, w: w * 0.4, h: h * 0.36 },
  ];
  const paw = (s: number): BufferGeometry[] => [
    loft([{ x: s * w * 0.62, z: 0.6, y: 1.1, w: 1.15, h: 1.3 }, { x: s * w * 0.6, z: 3.4, y: 0.8, w: 1.0, h: 0.95 }, { x: s * w * 0.56, z: 5.8, y: 0.72, w: 1.12, h: 0.85 }, { x: s * w * 0.56, z: 6.6, y: 0.55, w: 0.85, h: 0.55 }], (p, n) => (p.z > 4.6 ? r.pale : cut(r, 2)(p, n))),
    loft([{ x: s * w * 0.9, z: -8.2, y: 1.4, w: 0.9, h: 1.4 }, { x: s * w * 1.02, z: -6, y: 1.6, w: 1.2, h: 1.7 }, { x: s * w * 1.0, z: -3.6, y: 0.9, w: 1.0, h: 0.95 }], cut(r, 3)),
  ];
  return [loft(body, paint), ...paw(-1), ...paw(1)];
}

/** A beast's sleeping face, built round its own middle, looking along +z. */
function face(kind: BeastKind, r: Rock): BufferGeometry[] {
  switch (kind) {
    case 'fox':
      return [
        loft([{ z: -1.6, y: 0.1, w: 1.6, h: 1.3 }, { z: -0.7, y: 0.2, w: 2.7, h: 1.9, c: 0.5 }, { z: 1.6, y: 0, w: 2.3, h: 1.5, c: 0.5 }, { z: 1.95, y: -0.05, w: 1.95, h: 1.25 }, { z: 2.15, y: -0.5, w: 1.0, h: 0.75 }, { z: 4.0, y: -0.75, w: 0.55, h: 0.45 }], (p, n) => ((p.y < -0.35 && n.y < 0.6) || (Math.abs(p.x) > 1.6 && p.z > 0.6 && p.y < 0.1) ? r.pale : n.y > 0.86 && p.z < 0.6 ? MOSS : r.hi)),
        block(0.9, 0.6, 0.5, INK, 0, -0.5, 4.0),
        ...[-1, 1].flatMap((s) => [plate([[s * 0.55, 1.5, -0.2], [s * 2.6, 1.0, -0.3], [s * 2.15, 4.7, -0.6]], 0.7, r.hi), plate([[s * 0.95, 1.7, 0.2], [s * 2.2, 1.4, 0.15], [s * 1.95, 3.6, -0.1]], 0.3, r.pale), plate([[s * 1.98, 3.4, -0.5], [s * 2.36, 3.3, -0.5], [s * 2.18, 4.85, -0.62]], 0.78, INK)]),
        ...foxEyes(),
      ];
    case 'bear':
      return [
        loft([{ z: -1.8, y: 0, w: 1.8, h: 1.6 }, { z: -0.8, y: 0.1, w: 2.9, h: 2.4, c: 0.5 }, { z: 1.2, y: 0, w: 2.7, h: 2.2, c: 0.5 }, { z: 1.9, y: -0.2, w: 1.9, h: 1.5 }], (_, n) => (n.y > 0.8 ? MOSS : r.hi)),
        loft([{ z: 1.6, y: -0.7, w: 1.4, h: 1.0 }, { z: 3.1, y: -0.85, w: 1.0, h: 0.7 }], r.pale), block(1.1, 0.7, 0.4, INK, 0, -0.4, 3.1),
        ...[-1, 1].flatMap((s) => [loft([{ x: s * 2.2, z: -0.8, y: 2.1, w: 1.0, h: 1.0, c: 0.6 }, { x: s * 2.2, z: 0.1, y: 2.1, w: 0.9, h: 0.9, c: 0.6 }], r.hi), loft([{ x: s * 2.2, z: 0.1, y: 2.1, w: 0.55, h: 0.55, c: 0.6 }, { x: s * 2.2, z: 0.25, y: 2.1, w: 0.5, h: 0.5, c: 0.6 }], r.pale)]),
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

/** A great blunt head on a throat of pleats that wraps round the chin, an eye shut at each corner of the smile. */
function whaleFace(r: Rock): BufferGeometry[] {
  const roll = (y: number, out: number, k: number): BufferGeometry => {
    const w = 4.7 + out;
    return limb([[-w, y, -6.4, k * 0.8], [-w, y, -1.6, k], [-w * 0.93, y, 1.6, k], [-w * 0.62, y, 3.3, k], [0, y, 3.9 + out, k], [w * 0.62, y, 3.3, k], [w * 0.93, y, 1.6, k], [w, y, -1.6, k], [w, y, -6.4, k * 0.8]], y % 1.24 < 0.6 ? r.pale : 0xdcc9a6, 5);
  };
  return [
    loft([{ z: -5, y: 0.4, w: 4.7, h: 3.0, c: 0.5 }, { z: -1.6, y: 0.5, w: 4.6, h: 3.0, c: 0.5 }, { z: 1.4, y: 0.35, w: 4.3, h: 2.7, c: 0.5 }, { z: 2.8, y: 0.15, w: 3.8, h: 2.2, c: 0.5 }, { z: 3.25, y: 0, w: 3.3, h: 1.75, c: 0.5 }], (p, n) => (n.y > 0.8 && p.z < -1.6 ? MOSS : r.hi)),
    ...[[-2.15, -0.35, 0.62], [-1.5, 0.05, 0.66], [-0.85, 0.12, 0.62]].map(([y, out, k]) => roll(y!, out!, k!)),
    ...lids(2.1, 0.75, 3.3, 1.15),
    ...([[-1.1, 2.75, 1.7], [0.1, 2.6, 2.1], [1.0, 2.9, 1.3]] as const).map(([x, y, z], i) => block(0.7 - i * 0.12, 0.45, 0.7 - i * 0.12, r.pale, x, y, z, 1.3)),
  ];
}

/** A beast's face alone, about 1.6 m wide: the port's carved posts. */
export function beastHead(kind: BeastKind): BufferGeometry {
  const k = kind === 'whale' ? 0.2 : 0.29;
  return tag(join(face(kind, ROCK[kind])).scale(k, k, k), Surface.rock);
}

/** The stone beast asleep on an island's hill. */
export function beast(kind: BeastKind): Beast {
  const r = ROCK[kind];
  const stone: BufferGeometry[] = [];
  let turn = 0.25;
  let at = new Vector3(0, 6.2, 3.4);
  let back = { x: 0, y: 4.4, z: -4.6, r: 3.6 };
  if (kind === 'fox') {
    stone.push(...lying(r, 4.2, 4.4));
    ({ at, turn } = foxFace());
    if (MOOD.now === 'awake') stone.push(limb([[0, 3.4, 0.6, 2.3], [0, 5.2, 2.0, 2.0], [0, 6.8, 2.6, 1.7]], (_, n) => (n.z > 0.5 ? r.pale : r.hi), 7), limb(FOX_TAIL, (p, n) => (p.y > 10.8 ? r.pale : cut(r, 2, false)(p, n)), 7));
    else stone.push(limb([[-3.2, 1.6, -8.6, 1.0], [-6.2, 1.5, -8.2, 1.5], [-8.2, 1.35, -5.2, 1.75], [-8.4, 1.15, -1.4, 1.7], [-7.4, 0.85, 1.8, 1.25], [-6.4, 0.5, 3.8, 0.3]], (p, n) => (p.z > -0.2 ? r.pale : cut(r, 2)(p, n)), 7));
  } else if (kind === 'bear') {
    stone.push(...lying(r, 4.6, 4.8));
    at = new Vector3(0, 6.4, 3.0);
    back = { x: 0, y: 4.8, z: -4.6, r: 3.6 };
  } else if (kind === 'dragon') {
    stone.push(...lying(r, 3.9, 4.2));
    at = new Vector3(0, 7.4, 4.4);
    stone.push(limb([[0, 3.4, 0.6, 2.2], [0, 5.4, 2.4, 1.7], [0, 6.8, 3.4, 1.4]], cut(r, 9, false), 7));
    for (const [z, y, k] of [[1.6, 5.6, 1], [0.2, 4.9, 1.1], [-8.6, 4.1, 1.1], [-9.9, 2.9, 0.9]] as const) stone.push(plate([[0, y - 0.6, z + 0.9 * k], [0, y + 1.5 * k, z - 0.5 * k], [0, y - 0.6, z - 0.9 * k]], 0.5, r.pale));
    stone.push(limb([[2.6, 1.6, -9, 1.3], [5.4, 1.2, -9.6, 1.25], [7.3, 1.0, -7.8, 1.1], [7.7, 0.8, -5.0, 0.9], [7.1, 0.6, -2.4, 0.6], [6.4, 0.5, -0.6, 0.12]], cut(r, 2), 6));
    stone.push(plate([[6.8, 0.5, -1.4], [5.2, 0.6, 0.2], [6.1, 0.6, 1.6], [7.6, 0.6, 0.1]], 0.5, r.pale));
  } else if (kind === 'owl') {
    back = { x: 0, y: 3.45, z: -5.4, r: 3.6 };
    at = new Vector3(0, 7.4, 0.6);
    const chest: Paint = (p, n) => (n.z > 0.3 && Math.abs(p.x) < 2.6 && p.y < 6 ? (Math.floor(p.y / 1.1) + Math.floor(p.x + 20)) % 2 ? r.pale : 0xe0cdb0 : cut(r, 7)(p, n));
    stone.push(
      loft([{ z: -2.6, y: 2.6, w: 2.6, h: 2.8 }, { z: -1.2, y: 3.4, w: 3.5, h: 3.6, c: 0.5 }, { z: 1.6, y: 3.2, w: 3.3, h: 3.4, c: 0.5 }, { z: 2.6, y: 2.8, w: 2.4, h: 2.6 }], chest),
      loft([{ z: -11, y: 0.8, w: 2.6, h: 1.0 }, { z: -8.6, y: 1.6, w: 3.9, h: 1.8, c: 0.3 }, { z: -2.4, y: 1.7, w: 4.1, h: 1.7, c: 0.3 }], cut(r, 3.4)),
      ...[-1, 1].flatMap((s) => [
        loft([{ x: s * 4.6, z: -8.6, y: 1.0, w: 0.4, h: 0.8 }, { x: s * 4.5, z: -3.6, y: 2.4, w: 0.6, h: 2.0 }, { x: s * 4.0, z: 0.4, y: 3.6, w: 0.8, h: 2.7 }, { x: s * 3.4, z: 2.2, y: 3.8, w: 0.5, h: 2.0 }], (p, n) => (n.y > 0.75 ? MOSS : Math.floor(p.z + 20) % 4 < 2 ? r.lo : r.hi)),
        ...[-0.8, 0, 0.8].map((k) => block(0.6, 0.6, 1.8, 0xf2b14a, s * 1.5 + k, 0.3, 3.2)),
      ]),
    );
  } else {
    // Asleep half sunk in the lawn, the tail curled round to one side with its flukes up.
    back = { x: 0, y: 4.85, z: -4.6, r: 3.3 };
    at = new Vector3(0, 2.3, 4.4);
    turn = 0;
    const flank = (p: Vector3, n: Vector3): number => cut(r, 5)(p, n);
    stone.push(
      loft([{ z: -9, y: 1.3, w: 1.7, h: 1.4 }, { z: -6.6, y: 1.9, w: 3.3, h: 2.4 }, { z: -4.4, y: 2.4, w: 4.3, h: 2.95 }, { z: -0.4, y: 2.6, w: 4.7, h: 3.1 }], flank),
      limb([[0, 1.3, -8.4, 1.6], [2.6, 1.3, -10.4, 1.35], [5.8, 1.5, -10.2, 1.1], [8.0, 2.8, -8.4, 0.85], [8.7, 5.0, -7.2, 0.62], [8.8, 6.6, -6.8, 0.5]], (p, n) => (p.y > 2.4 && n.z > 0.4 ? r.pale : flank(p, n)), 7),
      ...[-1, 1].flatMap((s) => [
        plate([[8.8, 6.2, -6.8], [8.8 + s * 2.4, 7.3, -7.0], [8.8 + s * 4.3, 9.2, -7.5], [8.8 + s * 2.6, 9.3, -7.4], [8.8, 8.0, -6.9]], 0.6, r.hi),
        plate([[s * 4.5, 1.5, 3.4], [s * 7.4, 0.9, 1.6], [s * 9.2, 0.35, -1.6], [s * 7.2, 0.4, -1.2], [s * 4.5, 0.9, 0.4]], 0.7, r.lo),
      ]),
    );
  }
  stone.push(...face(kind, r).map((g) => g.rotateY(turn).translate(at.x, at.y, at.z)));
  // The long whale lies further back, its chin clear of the nearest prop.
  if (kind === 'whale') stone.forEach((g) => g.scale(0.92, 0.92, 0.92).translate(0, 0, -1.7));
  return { stone: bakeAo(tag(join(stone), Surface.rock), 0, 3, 0.3), back };
}

/** Ground cells (m) a standing beast's sides are sampled on, and the heights (m) that stop a walker. */
export const FEET = { cell: 1.2, r: 0.7, low: 0.45, high: 2.3 } as const;

/** The ground `skin` (in the world) stops a walker on: one circle per cell its faces cross at a kid's height, in the middle of what crosses. */
export function beastFeet(skin: BufferGeometry): { x: number; z: number; r: number }[] {
  const pos = skin.getAttribute('position');
  const [a, b, c, p] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  const cells = new Map<string, { x: number; z: number; n: number }>();
  for (let t = 0; t < pos.count; t += 3) {
    [a, b, c].forEach((v, k) => v.fromBufferAttribute(pos, t + k));
    if (Math.min(a.y, b.y, c.y) > FEET.high || Math.max(a.y, b.y, c.y) < FEET.low) continue;
    const n = Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / 0.5);
    for (let i = 0; i <= n; i++) {
      for (let j = 0; i + j <= n; j++) {
        p.copy(a).multiplyScalar(1 - (i + j) / n).addScaledVector(b, i / n).addScaledVector(c, j / n);
        if (p.y < FEET.low || p.y > FEET.high) continue;
        const key = `${Math.round(p.x / FEET.cell)},${Math.round(p.z / FEET.cell)}`;
        const cell = cells.get(key) ?? { x: 0, z: 0, n: 0 };
        cells.set(key, { x: cell.x + p.x, z: cell.z + p.z, n: cell.n + 1 });
      }
    }
  }
  return [...cells.values()].map(({ x, z, n }) => ({ x: x / n, z: z / n, r: FEET.r }));
}

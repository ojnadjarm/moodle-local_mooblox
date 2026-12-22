import { Vector3, type BufferGeometry } from 'three';
import { bakeAo } from '../world/landmarks/shapes';
import { Surface } from '../world/surfaces';
import { block, join, limb, loft, plate, tag, type Cut, type Paint } from './loft';

export type GuardianKind = 'fox' | 'owl' | 'bear' | 'dragon' | 'whale';

const CREAM = 0xf4e6cc;
const GRASS = 0xa1c270;
const MOSS = 0x71a35f;
const INK = 0x3b3346;
const GLOW = 0xffe08a;

/** What a guardian is cut from: lit rock, shaded rock, its pale parts. */
interface Rock {
  readonly hi: number;
  readonly lo: number;
  readonly pale: number;
}
const ROCK: Readonly<Record<GuardianKind, Rock>> = {
  fox: { hi: 0xf0a468, lo: 0xc97a4c, pale: CREAM },
  owl: { hi: 0xb9a8cf, lo: 0x8d7dab, pale: CREAM },
  bear: { hi: 0xc09a78, lo: 0x94705a, pale: 0xe6cfa8 },
  dragon: { hi: 0x7fc0a4, lo: 0x4f9483, pale: 0xf0e0b0 },
  whale: { hi: 0x8fb0d8, lo: 0x6488b8, pale: CREAM },
};

/** Where the island's landmark stands on it, how wide it may be, and the spring between its paws. */
export interface Guardian {
  readonly stone: BufferGeometry;
  readonly glow: BufferGeometry[];
  readonly back: { readonly x: number; readonly y: number; readonly z: number; readonly r: number };
}

/** Rock from its face's height and tilt: moss where rain lies, darker below. */
const cut = (r: Rock, top: number, moss = true): ((p: Vector3, n: Vector3) => number) => (p, n) => (moss && n.y > 0.8 && p.y > top * 0.45 ? (p.x * 3.1 + p.z * 2.3) % 2 < 1 ? MOSS : GRASS : n.y < -0.2 || p.y < top * 0.22 ? r.lo : r.hi);

/** A closed (or, with the island finished, shining) eye on a face at `z`: a sleepy arc of three stones. */
function lids(x: number, y: number, z: number, s: number, open: boolean): { stone: BufferGeometry[]; glow: BufferGeometry[] } {
  const stone: BufferGeometry[] = [];
  const glow: BufferGeometry[] = [];
  for (const k of [-1, 1]) {
    if (open) glow.push(plate([[k * x - s * 0.6, y - s * 0.1, z], [k * x, y - s * 0.55, z], [k * x + s * 0.6, y - s * 0.1, z], [k * x, y + s * 0.6, z]], 0.16, GLOW));
    else for (const [a, b, c, d] of [[-0.7, 0.18, -0.25, -0.12], [-0.25, -0.12, 0.25, -0.12], [0.25, -0.12, 0.7, 0.18]] as const) {
      stone.push(plate([[k * x + a * s, y + b * s + 0.14, z], [k * x + a * s, y + b * s - 0.14, z], [k * x + c * s, y + d * s - 0.14, z], [k * x + c * s, y + d * s + 0.14, z]], 0.2, INK));
    }
  }
  return { stone, glow };
}

/** Head pieces built round (0, 0, 0), then turned by `yaw` and set at `at`. */
const set = (parts: BufferGeometry[], at: Vector3, yaw: number): BufferGeometry[] => parts.map((g) => g.rotateY(yaw).translate(at.x, at.y, at.z));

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

/** The guardian of an island: a stone beast asleep on the hill; `open` = the island is finished and it wakes. */
export function guardian(kind: GuardianKind, open = false, turn = 0.45): Guardian {
  const r = ROCK[kind];
  const stone: BufferGeometry[] = [];
  const glow: BufferGeometry[] = [];
  const face = (x: number, y: number, z: number, s: number, into: BufferGeometry[]): void => {
    const e = lids(x, y, z, s, open);
    into.push(...e.stone);
    eyes.push(...e.glow);
  };
  const eyes: BufferGeometry[] = [];
  let head: BufferGeometry[] = [];
  let at = new Vector3(0, 6.2, 3.4);
  let back = { x: 0, y: 4.4, z: -4.6, r: 3.6 };
  if (kind === 'fox') {
    stone.push(...lying(r, 4.2, 4.4));
    head = [
      loft([{ z: -1.6, y: 0.1, w: 1.6, h: 1.3 }, { z: -0.7, y: 0.2, w: 2.7, h: 1.9, c: 0.5 }, { z: 1.6, y: 0, w: 2.3, h: 1.5, c: 0.5 }, { z: 1.95, y: -0.05, w: 1.95, h: 1.25 }, { z: 2.15, y: -0.5, w: 1.0, h: 0.75 }, { z: 4.0, y: -0.75, w: 0.55, h: 0.45 }], (p, n) => ((p.y < -0.35 && n.y < 0.6) || (Math.abs(p.x) > 1.6 && p.z > 0.6 && p.y < 0.1) ? r.pale : n.y > 0.86 && p.z < 0.6 ? MOSS : r.hi)),
      block(0.9, 0.6, 0.5, INK, 0, -0.5, 4.0),
      ...[-1, 1].flatMap((s) => [plate([[s * 0.55, 1.5, -0.2], [s * 2.6, 1.0, -0.3], [s * 2.15, 4.7, -0.6]], 0.7, r.hi), plate([[s * 0.95, 1.7, 0.2], [s * 2.2, 1.4, 0.15], [s * 1.95, 3.6, -0.1]], 0.3, r.pale), plate([[s * 1.98, 3.4, -0.5], [s * 2.36, 3.3, -0.5], [s * 2.18, 4.85, -0.62]], 0.78, INK)]),
    ];
    face(1.2, 0.35, 2.06, 0.85, head);
    stone.push(limb([[-3.2, 1.6, -8.6, 1.0], [-6.2, 1.5, -8.2, 1.5], [-8.2, 1.35, -5.2, 1.75], [-8.4, 1.15, -1.4, 1.7], [-7.4, 0.85, 1.8, 1.25], [-6.4, 0.5, 3.8, 0.3]], (p, n) => (p.z > -0.2 ? r.pale : cut(r, 2)(p, n)), 7));
  } else if (kind === 'bear') {
    stone.push(...lying(r, 4.6, 4.8));
    at = new Vector3(0, 6.4, 3.0);
    back = { x: 0, y: 4.8, z: -4.6, r: 3.6 };
    head = [
      loft([{ z: -1.8, y: 0, w: 1.8, h: 1.6 }, { z: -0.8, y: 0.1, w: 2.9, h: 2.4, c: 0.5 }, { z: 1.2, y: 0, w: 2.7, h: 2.2, c: 0.5 }, { z: 1.9, y: -0.2, w: 1.9, h: 1.5 }], (_, n) => (n.y > 0.8 ? MOSS : r.hi)),
      loft([{ z: 1.6, y: -0.7, w: 1.4, h: 1.0 }, { z: 3.1, y: -0.85, w: 1.0, h: 0.7 }], r.pale), block(1.1, 0.7, 0.4, INK, 0, -0.4, 3.1),
      ...[-1, 1].flatMap((s) => [loft([{ x: s * 2.2, z: -0.8, y: 2.1, w: 1.0, h: 1.0, c: 0.6 }, { x: s * 2.2, z: 0.1, y: 2.1, w: 0.9, h: 0.9, c: 0.6 }], r.hi), loft([{ x: s * 2.2, z: 0.1, y: 2.1, w: 0.55, h: 0.55, c: 0.6 }, { x: s * 2.2, z: 0.25, y: 2.1, w: 0.5, h: 0.5, c: 0.6 }], r.pale)]),
    ];
    face(1.3, 0.55, 2.0, 0.85, head);
  } else if (kind === 'dragon') {
    stone.push(...lying(r, 3.9, 4.2));
    at = new Vector3(0, 7.4, 4.4);
    stone.push(limb([[0, 3.4, 0.6, 2.2], [0, 5.4, 2.4, 1.7], [0, 6.8, 3.4, 1.4]], cut(r, 9, false), 7));
    head = [
      loft([{ z: -1.4, y: 0.2, w: 1.3, h: 1.1 }, { z: -0.4, y: 0.3, w: 1.9, h: 1.5 }, { z: 1.2, y: 0, w: 1.6, h: 1.1 }, { z: 3.6, y: -0.35, w: 1.15, h: 0.75 }, { z: 4.0, y: -0.35, w: 0.8, h: 0.5 }], (_, n) => (n.y < -0.3 ? r.pale : r.hi)),
      ...[-1, 1].flatMap((s) => [limb([[s * 1.1, 1.3, -0.6, 0.45], [s * 1.7, 2.6, -1.5, 0.32], [s * 1.6, 3.9, -1.8, 0.06]], r.pale, 5), block(0.3, 0.25, 0.3, INK, s * 0.5, 0.35, 3.7), plate([[s * 1.6, 0.6, -0.6], [s * 3.1, 1.3, -1.6], [s * 1.7, -0.5, -1.0]], 0.3, r.lo)]),
    ];
    face(0.95, 0.75, 1.3, 0.7, head);
    for (const [z, y, k] of [[1.6, 5.6, 1], [0.2, 4.9, 1.1], [-8.6, 4.1, 1.1], [-9.9, 2.9, 0.9]] as const) stone.push(plate([[0, y - 0.6, z + 0.9 * k], [0, y + 1.5 * k, z - 0.5 * k], [0, y - 0.6, z - 0.9 * k]], 0.5, r.pale));
    stone.push(limb([[2.6, 1.6, -9, 1.3], [5.6, 1.2, -9.4, 1.25], [7.9, 1.0, -6.8, 1.1], [8.3, 0.8, -3.2, 0.9], [7.4, 0.6, 0, 0.6], [6.4, 0.5, 2.2, 0.12]], cut(r, 2), 6));
    stone.push(plate([[6.9, 0.5, 1.4], [5.2, 0.6, 3.0], [6.1, 0.6, 4.4], [7.7, 0.6, 2.9]], 0.5, r.pale));
  } else if (kind === 'owl') {
    back = { x: 0, y: 3.4, z: -5.4, r: 3.6 };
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
    head = [
      loft([{ z: -2.2, y: 0, w: 2.2, h: 1.7 }, { z: -1.2, y: 0.1, w: 3.1, h: 2.3, c: 0.5 }, { z: 1.2, y: 0.1, w: 3.0, h: 2.2, c: 0.5 }, { z: 2.0, y: 0, w: 2.4, h: 1.7 }], (_, n) => (n.y > 0.8 ? MOSS : r.hi)),
      ...[-1, 1].flatMap((s) => [loft([{ x: s * 1.2, z: 1.8, y: 0.1, w: 1.25, h: 1.35, c: 0.6 }, { x: s * 1.2, z: 2.25, y: 0.1, w: 1.1, h: 1.2, c: 0.6 }], r.pale), plate([[s * 1.0, 1.9, 0.6], [s * 3.0, 1.5, 0.2], [s * 2.9, 4.0, -0.2]], 0.8, r.lo)]),
      loft([{ z: 2.0, y: -0.3, w: 0.55, h: 0.8 }, { z: 3.0, y: -0.8, w: 0.16, h: 0.3 }], 0xf2b14a),
    ];
    face(1.25, 0.1, 2.36, 0.85, head);
  } else {
    back = { x: 0, y: 4.6, z: -3.4, r: 3.6 };
    const pleat: Paint = (p, n) => (p.y < 2.1 && n.y < 0.5 && n.z < 0.6 ? (Math.floor(p.y / 0.7) % 2 ? r.pale : 0xdcc9a6) : cut(r, 5)(p, n));
    stone.push(
      loft([{ z: -11.4, y: 1.4, w: 0.9, h: 0.9 }, { z: -8.6, y: 1.6, w: 2.4, h: 1.9 }, { z: -5.4, y: 2.0, w: 4.0, h: 2.6, c: 0.3 }, { z: -1.4, y: 2.0, w: 4.7, h: 2.6, c: 0.3 }, { z: 2.6, y: 2.2, w: 4.5, h: 2.8 }, { z: 5.2, y: 2.3, w: 4.3, h: 2.8 }, { z: 6.4, y: 2.2, w: 3.6, h: 2.3 }], pleat),
      loft([{ z: 4.6, y: 0.9, w: 4.2, h: 1.0 }, { z: 6.5, y: 0.95, w: 3.7, h: 0.85 }, { z: 6.8, y: 0.95, w: 3.3, h: 0.6 }], (_, n) => (n.z > 0.5 ? r.pale : 0xdcc9a6)),
      ...[-1, 1].flatMap((s) => [plate([[0, 2.0, -11], [s * 4.2, 4.6, -13], [s * 2.6, 4.4, -13.6], [0, 2.6, -12.4]], 0.8, r.hi), plate([[s * 4.2, 1.0, 2.0], [s * 8.2, 0.3, -0.8], [s * 7.4, 0.3, -2.4], [s * 4.4, 0.8, -1.0]], 0.7, r.lo)]),
    );
    turn = 0;
    at = new Vector3(0, 0, 0);
    head = [];
    face(2.1, 3.1, 6.5, 1.0, head);
  }
  stone.push(...set(head, at, turn));
  glow.push(...set(eyes, at, turn));
  return { stone: bakeAo(tag(join(stone), Surface.rock), 0, 3, 0.3), glow, back };
}

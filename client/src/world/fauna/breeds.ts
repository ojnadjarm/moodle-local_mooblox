import type { BufferGeometry, Vector3 } from 'three';
import type { BeastKind } from '../beasts';
import { block, join, limb, loft, plate, type Paint } from '../loft';
import { PropColour } from '../props/prop-shapes';
import { J, type Body, type Flesh, type Joint, type P3 } from './rig';

/** The five families' young, all facing +z at rest on y 0; the whale's 0 is the water. */
const INK = 0x2b2233;
const WHITE = 0xffffff;
const LIT = PropColour.lamp;

const part = (j: Joint, ...g: BufferGeometry[]): Flesh => ({ g: join(g), j: J[j] });
const bent = (j: Joint, to: Joint, bend: (p: Vector3) => number, ...g: BufferGeometry[]): Flesh => ({ g: join(g), j: J[j], to: J[to], bend });
/** `make` for the left (+x, 1) and the right (-1). */
const both = (l: Joint, make: (s: 1 | -1) => BufferGeometry[]): Flesh[] => [1, -1].map((s, i) => ({ g: join(make(s as 1 | -1)), j: J[l] + i }));
const mirror = (l: 'arm' | 'leg' | 'ear', p: P3): Partial<Record<Joint, P3>> => ({ [`${l}L`]: p, [`${l}R`]: [-p[0], p[1], p[2]] });

/** Two round eyes with a light in each, on a face at `z`. */
function eyes(x: number, y: number, z: number, w: number, h: number): Flesh {
  return part('eyes', ...[1, -1].flatMap((s) => [
    plate([[s * x - w, y - h * 0.55, z], [s * x + w, y - h * 0.55, z], [s * x + w, y + h * 0.55, z], [s * x + w * 0.4, y + h, z], [s * x - w * 0.4, y + h, z], [s * x - w, y + h * 0.55, z]], 0.05, INK),
    block(w * 0.7, h * 0.55, 0.02, WHITE, s * x + w * 0.3, y + h * 0.45, z + 0.035),
  ]));
}

/** A leg down from its joint: two sections, and a paw. */
const leg = (x: number, y: number, z: number, r: number, paint: Paint, paw: number): BufferGeometry[] => [
  limb([[x, y + 0.06, z, r * 1.35], [x, y * 0.5, z - 0.03, r], [x, 0.07, z, r * 0.85]], paint, 5),
  block(r * 2.1, 0.09, r * 2.9, paw, x, 0.045, z + r * 0.5, 1.1),
];

function butterfly(wing: number, edge: number): BufferGeometry[] {
  return [1, -1].map((s) => plate([[0, 0, 0.03], [s * 0.1, 0, 0.17], [s * 0.19, 0, 0.11], [s * 0.1, 0, 0], [s * 0.15, 0, -0.1], [s * 0.05, 0, -0.13], [0, 0, -0.04]], 0.015, (p) => (Math.abs(p.x) > 0.095 ? edge : wing)));
}

const FUR = { hi: 0xee7a35, mid: 0xdd6328, pale: 0xfff0d2 } as const;
function fox(): Body {
  const coat: Paint = (p, n) => (n.y < -0.4 || (p.z > 0.4 && n.z > 0.3) ? FUR.pale : n.y > 0.5 ? FUR.hi : FUR.mid);
  const brush: Paint = (p) => (p.z < -1.16 ? FUR.pale : p.z > -0.66 ? FUR.mid : FUR.hi);
  const [hy, hz] = [0.84, 0.56];
  return {
    flesh: [
      bent('body', 'rump', (p) => (0.14 - p.z) / 0.34, loft([{ z: -0.52, y: 0.52, w: 0.12, h: 0.12 }, { z: -0.36, y: 0.53, w: 0.215, h: 0.205 }, { z: -0.12, y: 0.55, w: 0.2, h: 0.18 }, { z: 0.1, y: 0.56, w: 0.2, h: 0.185 }, { z: 0.32, y: 0.57, w: 0.235, h: 0.225 }, { z: 0.47, y: 0.63, w: 0.15, h: 0.16 }], coat)),
      part('head',
        loft([{ z: hz - 0.2, y: hy, w: 0.2, h: 0.17 }, { z: hz - 0.07, y: hy + 0.02, w: 0.315, h: 0.255, c: 0.5 }, { z: hz + 0.18, y: hy, w: 0.27, h: 0.205, c: 0.5 }, { z: hz + 0.25, y: hy - 0.06, w: 0.13, h: 0.11 }, { z: hz + 0.48, y: hy - 0.1, w: 0.06, h: 0.05 }], (p, n) => ((p.y < hy - 0.05 && n.y < 0.5) || (Math.abs(p.x) > 0.16 && p.z > hz + 0.05 && p.y < hy) ? FUR.pale : n.y > 0.6 ? FUR.hi : FUR.mid)),
        block(0.1, 0.075, 0.07, INK, 0, hy - 0.065, hz + 0.49),
        ...[1, -1].flatMap((s) => [
          // Cheek ruff, and the pale spot over each eye.
          plate([[s * 0.24, hy + 0.04, hz + 0.02], [s * 0.39, hy - 0.11, hz - 0.08], [s * 0.2, hy - 0.2, hz + 0.02]], 0.06, FUR.pale),
          plate([[s * 0.1, hy + 0.19, hz + 0.19], [s * 0.19, hy + 0.19, hz + 0.18], [s * 0.15, hy + 0.235, hz + 0.15]], 0.03, FUR.pale),
        ])),
      eyes(0.145, hy + 0.04, hz + 0.215, 0.05, 0.068),
      ...both('earL', (s) => [
        plate([[s * 0.06, hy + 0.19, hz - 0.02], [s * 0.3, hy + 0.13, hz - 0.05], [s * 0.255, hy + 0.5, hz - 0.08]], 0.09, FUR.mid),
        plate([[s * 0.11, hy + 0.2, hz + 0.035], [s * 0.255, hy + 0.17, hz + 0.02], [s * 0.235, hy + 0.4, hz - 0.01]], 0.03, FUR.pale),
        plate([[s * 0.19, hy + 0.37, hz - 0.06], [s * 0.285, hy + 0.35, hz - 0.06], [s * 0.26, hy + 0.57, hz - 0.085]], 0.11, INK),
      ]),
      ...both('armL', (s) => leg(s * 0.13, 0.46, 0.34, 0.07, (p) => (p.y < 0.3 ? INK : FUR.mid), INK)),
      ...both('legL', (s) => leg(s * 0.13, 0.46, -0.36, 0.075, (p) => (p.y < 0.24 ? INK : FUR.mid), INK)),
      bent('tail', 'tip', (p) => (-0.74 - p.z) / 0.3, limb([[0, 0.56, -0.48, 0.07], [0, 0.56, -0.66, 0.14], [0, 0.56, -0.92, 0.19], [0, 0.56, -1.2, 0.16], [0, 0.56, -1.42, 0.02]], brush, 7)),
    ],
    at: { body: [0, 0.5, 0], rump: [0, 0.55, 0], head: [0, 0.68, 0.42], eyes: [0, hy + 0.04, hz + 0.2], ...mirror('arm', [0.13, 0.46, 0.34]), ...mirror('leg', [0.13, 0.46, -0.36]), tail: [0, 0.56, -0.5], tip: [0, 0.56, -0.9], ...mirror('ear', [0.18, hy + 0.16, hz - 0.04]) } as Body['at'],
    on: { eyes: 'head', legL: 'rump', legR: 'rump', tail: 'rump', tip: 'tail', earL: 'head', earR: 'head' },
    toys: [...butterfly(0xffd84d, 0xff8a5c), plate([[0, 0, 0.16], [0.09, 0, 0.05], [0.07, 0, -0.08], [0, 0, -0.17], [-0.07, 0, -0.08], [-0.09, 0, 0.05]], 0.015, (p) => (p.x > 0 ? 0xe2582c : 0xf29a38))],
  };
}

const HIDE = { hi: 0xa9754b, mid: 0x8b5b3a, lo: 0x6b4430, pale: 0xf0d3a2 } as const;
function bear(): Body {
  const coat: Paint = (p, n) => (n.z > 0.45 && p.z > 0.3 && p.y > 0.42 && p.y < 0.72 ? HIDE.pale : n.y > 0.5 ? HIDE.hi : n.y < -0.4 ? HIDE.lo : HIDE.mid);
  const [hy, hz] = [0.84, 0.58];
  return {
    flesh: [
      bent('body', 'rump', (p) => (0.14 - p.z) / 0.34, loft([{ z: -0.6, y: 0.5, w: 0.17, h: 0.17, c: 0.5 }, { z: -0.44, y: 0.52, w: 0.33, h: 0.31, c: 0.5 }, { z: -0.14, y: 0.54, w: 0.35, h: 0.31, c: 0.5 }, { z: 0.12, y: 0.55, w: 0.33, h: 0.3, c: 0.5 }, { z: 0.36, y: 0.57, w: 0.3, h: 0.28, c: 0.5 }, { z: 0.5, y: 0.62, w: 0.19, h: 0.19 }], coat)),
      part('head',
        loft([{ z: hz - 0.26, y: hy, w: 0.2, h: 0.18 }, { z: hz - 0.12, y: hy + 0.02, w: 0.34, h: 0.3, c: 0.5 }, { z: hz + 0.14, y: hy + 0.01, w: 0.325, h: 0.28, c: 0.5 }, { z: hz + 0.23, y: hy - 0.01, w: 0.22, h: 0.19, c: 0.5 }], (_, n) => (n.y > 0.5 ? HIDE.hi : HIDE.mid)),
        loft([{ z: hz + 0.16, y: hy - 0.08, w: 0.17, h: 0.13 }, { z: hz + 0.39, y: hy - 0.1, w: 0.125, h: 0.09 }], HIDE.pale),
        block(0.13, 0.085, 0.06, INK, 0, hy - 0.045, hz + 0.4),
        ...[1, -1].map((s) => plate([[s * 0.1, hy + 0.17, hz + 0.22], [s * 0.2, hy + 0.16, hz + 0.21], [s * 0.16, hy + 0.21, hz + 0.18]], 0.03, HIDE.pale))),
      eyes(0.15, hy + 0.055, hz + 0.235, 0.042, 0.056),
      ...both('earL', (s) => [
        limb([[s * 0.24, hy + 0.27, hz - 0.13, 0.12], [s * 0.24, hy + 0.27, hz - 0.03, 0.11]], HIDE.mid, 7),
        limb([[s * 0.24, hy + 0.265, hz - 0.04, 0.065], [s * 0.24, hy + 0.265, hz - 0.01, 0.06]], HIDE.pale, 6),
      ]),
      ...both('armL', (s) => leg(s * 0.2, 0.42, 0.34, 0.115, (p) => (p.y < 0.26 ? HIDE.lo : HIDE.mid), HIDE.lo)),
      ...both('legL', (s) => leg(s * 0.2, 0.42, -0.38, 0.125, (p) => (p.y < 0.24 ? HIDE.lo : HIDE.mid), HIDE.lo)),
      part('tail', limb([[0, 0.6, -0.56, 0.07], [0, 0.63, -0.68, 0.1], [0, 0.62, -0.76, 0.04]], HIDE.hi, 6)),
    ],
    at: { body: [0, 0.5, 0], rump: [0, 0.55, 0], head: [0, 0.68, 0.42], eyes: [0, hy + 0.055, hz + 0.22], ...mirror('arm', [0.2, 0.42, 0.34]), ...mirror('leg', [0.2, 0.42, -0.38]), tail: [0, 0.6, -0.56], tip: [0, 0.6, -0.7], ...mirror('ear', [0.24, hy + 0.2, hz - 0.08]) } as Body['at'],
    on: { eyes: 'head', legL: 'rump', legR: 'rump', tail: 'rump', tip: 'tail', earL: 'head', earR: 'head' },
    toys: [join([
      loft([{ z: -0.24, y: 0, w: 0.02, h: 0.05 }, { z: -0.08, y: 0, w: 0.055, h: 0.1 }, { z: 0.1, y: 0, w: 0.06, h: 0.11 }, { z: 0.26, y: -0.01, w: 0.025, h: 0.04 }], (_, n) => (n.y < -0.3 ? 0xffe9d2 : n.y > 0.5 ? 0xe2604a : 0xff9a78)),
      plate([[0, 0, -0.2], [0, 0.13, -0.38], [0, -0.13, -0.38]], 0.03, 0xe2604a), plate([[0, 0.09, 0.06], [0, 0.19, -0.06], [0, 0.08, -0.08]], 0.03, 0xe2604a),
    ])],
  };
}

const SCALE = { hi: 0x45bcae, mid: 0x2f9d93, lo: 0x1f7274 } as const;
const GOLD = { hi: 0xf7cd6b, lo: 0xe2a845 } as const;
const EMBER = { hi: 0xffa347, mid: 0xf57d2d, lo: 0xd9522a } as const;
const HORN = 0xf9eed8;
function dragon(): Body {
  const hide: Paint = (p, n) => (n.y < -0.35 || (n.z > 0.35 && p.y < 0.95 && p.z > 0.3) ? (Math.floor((p.y - p.z) * 9 + 40) % 2 ? GOLD.hi : GOLD.lo) : n.y > 0.5 ? SCALE.hi : SCALE.mid);
  const scales: Paint = (_, n) => (n.y > 0.4 ? SCALE.hi : n.y < -0.4 ? SCALE.lo : SCALE.mid);
  const [hy, hz] = [1.0, 0.62];
  const spine = (y: number, z: number, r: number): BufferGeometry => plate([[0, y, z + r], [0, y + r * 1.25, z - r * 0.5], [0, y, z - r]], 0.05, EMBER.hi);
  const wing = (s: 1 | -1): BufferGeometry[] => {
    const [root, wrist]: [P3, P3] = [[s * 0.14, 0.74, 0.16], [s * 0.55, 1.0, 0.1]];
    const tips: P3[] = [[s * 1.15, 1.02, -0.02], [s * 1.08, 0.86, -0.36], [s * 0.7, 0.74, -0.56], [s * 0.16, 0.68, -0.34]];
    const out: BufferGeometry[] = [limb([[...root, 0.06], [...wrist, 0.042]], SCALE.mid, 5), limb([[...wrist, 0.035], [...tips[0]!, 0.01]], SCALE.lo, 4)];
    tips.slice(1).forEach((q, k) => {
      const p = tips[k]!;
      const dip = [0, 1, 2].map((i) => ((p[i]! + q[i]!) / 2) * 0.82 + wrist[i]! * 0.18) as unknown as P3;
      out.push(plate([wrist, p, dip, q], 0.025, [EMBER.hi, EMBER.mid, EMBER.lo][k]!));
    });
    return out;
  };
  return {
    flesh: [
      bent('body', 'rump', (p) => (0.14 - p.z) / 0.34, loft([{ z: -0.54, y: 0.5, w: 0.13, h: 0.12 }, { z: -0.36, y: 0.52, w: 0.23, h: 0.21 }, { z: -0.12, y: 0.54, w: 0.25, h: 0.21 }, { z: 0.1, y: 0.56, w: 0.24, h: 0.21 }, { z: 0.34, y: 0.6, w: 0.2, h: 0.2 }, { z: 0.46, y: 0.66, w: 0.13, h: 0.14 }], hide), spine(0.74, 0.16, 0.1)),
      part('rump', spine(0.72, -0.08, 0.11), spine(0.68, -0.34, 0.09)),
      bent('body', 'head', (p) => (p.y - 0.66) / 0.22, limb([[0, 0.6, 0.34, 0.17], [0, 0.78, 0.45, 0.14], [0, 0.98, 0.52, 0.14]], hide, 7)),
      part('head',
        loft([{ z: hz - 0.2, y: hy + 0.02, w: 0.16, h: 0.15 }, { z: hz - 0.06, y: hy + 0.06, w: 0.27, h: 0.22, c: 0.5 }, { z: hz + 0.14, y: hy + 0.03, w: 0.24, h: 0.18, c: 0.5 }, { z: hz + 0.24, y: hy - 0.03, w: 0.16, h: 0.115 }, { z: hz + 0.46, y: hy - 0.04, w: 0.135, h: 0.095 }, { z: hz + 0.52, y: hy - 0.05, w: 0.08, h: 0.05 }], (p, n) => (n.y < -0.3 || p.y < hy - 0.09 ? GOLD.hi : n.y > 0.5 ? SCALE.hi : SCALE.mid)),
        ...[1, -1].flatMap((s) => [
          limb([[s * 0.13, hy + 0.2, hz - 0.08, 0.055], [s * 0.2, hy + 0.36, hz - 0.2, 0.04], [s * 0.21, hy + 0.46, hz - 0.34, 0.008]], HORN, 5),
          plate([[s * 0.24, hy + 0.1, hz - 0.06], [s * 0.45, hy + 0.2, hz - 0.2], [s * 0.38, hy + 0.02, hz - 0.18], [s * 0.22, hy - 0.08, hz - 0.08]], 0.035, EMBER.mid),
          block(0.04, 0.03, 0.05, INK, s * 0.07, hy + 0.045, hz + 0.47),
        ]), spine(hy + 0.24, hz - 0.06, 0.07)),
      part('eyes', ...[1, -1].flatMap((s) => [
        plate([[s * 0.15 - 0.065, hy + 0.04, hz + 0.195], [s * 0.15 + 0.065, hy + 0.04, hz + 0.185], [s * 0.15 + 0.065, hy + 0.15, hz + 0.155], [s * 0.15, hy + 0.19, hz + 0.145], [s * 0.15 - 0.065, hy + 0.15, hz + 0.165]], 0.07, 0xffc42e),
        plate([[s * 0.15 - 0.024, hy + 0.05, hz + 0.225], [s * 0.15 + 0.024, hy + 0.05, hz + 0.225], [s * 0.15 + 0.024, hy + 0.15, hz + 0.19], [s * 0.15 - 0.024, hy + 0.15, hz + 0.19]], 0.03, INK),
      ])),
      ...both('armL', (s) => leg(s * 0.16, 0.46, 0.32, 0.075, scales, SCALE.lo)),
      ...both('legL', (s) => leg(s * 0.17, 0.46, -0.34, 0.09, scales, SCALE.lo)),
      bent('tail', 'tip', (p) => (-0.78 - p.z) / 0.3, limb([[0, 0.5, -0.5, 0.11], [0, 0.49, -0.8, 0.08], [0, 0.49, -1.12, 0.05], [0, 0.5, -1.34, 0.03]], scales, 6)),
      // The flame at the tail's end is a lamp: it lights up after dark.
      part('tip', plate([[0, 0.5, -1.28], [0, 0.66, -1.42], [0, 0.55, -1.68], [0, 0.42, -1.5]], 0.09, (p) => (p.z < -1.45 ? EMBER.hi : LIT)), plate([[0.02, 0.5, -1.3], [0.12, 0.5, -1.46], [0, 0.5, -1.62], [-0.12, 0.5, -1.46]], 0.07, LIT)),
      ...both('earL', wing),
    ],
    at: { body: [0, 0.5, 0], rump: [0, 0.54, 0], head: [0, 0.78, 0.44], eyes: [0, hy + 0.1, hz + 0.16], ...mirror('arm', [0.16, 0.46, 0.32]), ...mirror('leg', [0.17, 0.46, -0.34]), tail: [0, 0.5, -0.5], tip: [0, 0.49, -0.94], ...mirror('ear', [0.13, 0.73, 0.16]) } as Body['at'],
    on: { eyes: 'head', legL: 'rump', legR: 'rump', tail: 'rump', tip: 'tail' },
    toys: [limb([[0, -0.09, 0, 0.03], [0, 0, 0, 0.1], [0, 0.09, 0, 0.06], [0, 0.22, 0, 0.005]], (p) => (p.y > 0.08 ? EMBER.hi : LIT), 6)],
  };
}

const PLUME = { hi: 0xc4a48c, mid: 0x9d7c6c, lo: 0x755a56, pale: 0xfff3dc, bar: 0xd3aa82 } as const;
function owl(): Body {
  // Rows of chevrons down the breast, pale spots on the back.
  const down: Paint = (p, n) => (n.z > 0.25 ? (Math.floor(p.y * 11 + Math.abs(p.x) * 5) % 3 ? PLUME.pale : PLUME.bar) : Math.floor(p.y * 7 + Math.atan2(p.x, p.z) * 3 + 20) % 3 ? PLUME.mid : PLUME.hi);
  const [hy, hz] = [0.98, 0.04];
  const feathers = (s: 1 | -1, x0: number, n: number, len: number): BufferGeometry[] => Array.from({ length: n }, (_, k) => {
    const x = s * (x0 + k * 0.13);
    return plate([[x - s * 0.02, 0.8, 0.03], [x + s * 0.14, 0.8, 0.03], [x + s * 0.19, 0.79, -len * (1 - 0.1 * k)], [x + s * 0.04, 0.79, -len * (1.04 - 0.1 * k)]], 0.025, (p) => (p.z < -len * 0.55 ? (k % 2 ? PLUME.lo : PLUME.bar) : PLUME.mid));
  });
  return {
    flesh: [
      part('body',
        limb([[0, 0.1, -0.06, 0.13], [0, 0.24, -0.02, 0.29], [0, 0.5, 0, 0.345], [0, 0.76, 0, 0.3], [0, 0.94, 0.01, 0.2]], down, 10),
        ...[1, -1].map((s) => block(0.13, 0.09, 0.2, 0xf2b04a, s * 0.12, 0.045, 0.14, 1.15))),
      part('head',
        limb([[0, hy - 0.16, hz, 0.24], [0, hy, hz, 0.35], [0, hy + 0.2, hz, 0.33], [0, hy + 0.36, hz - 0.03, 0.17]], (_, n) => (n.y > 0.55 ? PLUME.lo : PLUME.mid), 10),
        ...[1, -1].flatMap((s) => [
          // The face's two dishes of pale feathers.
          plate(Array.from({ length: 8 }, (_, i): P3 => { const a = (i / 8) * 2 * Math.PI; return [s * 0.155 + Math.cos(a) * 0.19, hy + 0.06 + Math.sin(a) * 0.2, hz + 0.3 - 0.05 * Math.abs(Math.cos(a) + s) ]; }), 0.06, PLUME.pale),
          plate([[s * 0.01, hy + 0.2, hz + 0.35], [s * 0.2, hy + 0.34, hz + 0.27], [s * 0.34, hy + 0.3, hz + 0.24], [s * 0.2, hy + 0.27, hz + 0.31]], 0.05, PLUME.lo),
        ]),
        limb([[0, hy + 0.06, hz + 0.33, 0.055], [0, hy - 0.02, hz + 0.41, 0.045], [0, hy - 0.1, hz + 0.39, 0.006]], 0xf2b04a, 5)),
      part('eyes', ...[1, -1].flatMap((s) => [
        limb([[s * 0.155, hy + 0.07, hz + 0.3, 0.13], [s * 0.155, hy + 0.07, hz + 0.345, 0.118]], LIT, 8),
        limb([[s * 0.15, hy + 0.07, hz + 0.33, 0.075], [s * 0.15, hy + 0.07, hz + 0.36, 0.068]], INK, 7),
        block(0.045, 0.045, 0.02, WHITE, s * 0.15 + 0.03, hy + 0.105, hz + 0.365),
      ])),
      ...both('earL', (s) => [plate([[s * 0.1, hy + 0.3, hz + 0.08], [s * 0.27, hy + 0.24, hz + 0.06], [s * 0.3, hy + 0.55, hz - 0.02]], 0.08, PLUME.lo)]),
      // The wing is modelled spread: arm and hand, each a row of feathers under a smooth front edge.
      ...both('armL', (s) => [limb([[s * 0.24, 0.8, 0.05, 0.075], [s * 0.72, 0.8, 0.07, 0.05]], PLUME.hi, 5), ...feathers(s, 0.24, 4, 0.5)]),
      ...both('legL', (s) => [limb([[s * 0.7, 0.8, 0.07, 0.05], [s * 1.2, 0.8, 0.0, 0.015]], PLUME.hi, 5), ...feathers(s, 0.7, 4, 0.52)]),
      part('tail', ...[-1, 0, 1].map((k) => plate([[k * 0.1 - 0.06, 0.2, -0.16], [k * 0.1 + 0.06, 0.2, -0.16], [k * 0.15 + 0.07, 0.06, -0.52], [k * 0.15 - 0.07, 0.06, -0.52]], 0.03, k ? PLUME.lo : PLUME.bar))),
    ],
    at: { body: [0, 0.08, 0], rump: [0, 0.3, 0], head: [0, hy - 0.1, hz], eyes: [0, hy + 0.07, hz + 0.3], ...mirror('arm', [0.24, 0.8, 0.03]), ...mirror('leg', [0.72, 0.8, 0.03]), tail: [0, 0.22, -0.14], tip: [0, 0.2, -0.3], ...mirror('ear', [0.18, hy + 0.26, hz + 0.06]) } as Body['at'],
    on: { eyes: 'head', legL: 'armL', legR: 'armR', earL: 'head', earR: 'head' },
    toys: butterfly(LIT, 0xfff3d6),
  };
}

const SEA = { hi: 0x86b9ee, mid: 0x639bd8, lo: 0x4a7dbb, spot: 0xb4d8f7, pale: 0xfbf1dc, groove: 0xd9cdb9 } as const;
function whale(): Body {
  const skin: Paint = (p, n) => (n.y < -0.25 && p.z > -0.9 ? (p.z > 0.1 && Math.floor(Math.abs(p.x) * 14) % 2 ? SEA.groove : SEA.pale) : n.y > 0.55 ? (Math.sin(p.x * 23 + p.z * 17) > 0.86 ? SEA.spot : SEA.hi) : n.y < -0.3 ? SEA.lo : SEA.mid);
  return {
    flesh: [
      bent('body', 'rump', (p) => (0.1 - p.z) / 0.6, loft([
        { z: -1.45, y: 0.02, w: 0.07, h: 0.09 }, { z: -1.1, y: 0.02, w: 0.17, h: 0.18 }, { z: -0.6, y: 0.0, w: 0.38, h: 0.34, c: 0.5 }, { z: -0.1, y: -0.02, w: 0.53, h: 0.46, c: 0.5 },
        { z: 0.45, y: -0.02, w: 0.56, h: 0.49, c: 0.5 }, { z: 0.85, y: -0.03, w: 0.48, h: 0.42, c: 0.5 }, { z: 1.12, y: -0.06, w: 0.3, h: 0.26, c: 0.5 }, { z: 1.2, y: -0.07, w: 0.16, h: 0.13 }], skin)),
      part('body',
        // The smile: a dark line from the chin back to under the eye.
        ...[1, -1].flatMap((s) => [
          plate([[s * 0.06, -0.14, 1.21], [s * 0.34, -0.12, 1.08], [s * 0.34, -0.155, 1.08], [s * 0.06, -0.175, 1.21]], 0.03, SEA.lo),
          plate([[s * 0.34, -0.12, 1.08], [s * 0.54, -0.02, 0.74], [s * 0.54, -0.06, 0.73], [s * 0.34, -0.155, 1.08]], 0.03, SEA.lo),
        ]), block(0.14, 0.05, 0.12, SEA.lo, 0, 0.465, 0.5)),
      part('rump', plate([[0, 0.3, -0.42], [0, 0.58, -0.72], [0, 0.24, -0.82]], 0.07, SEA.lo)),
      part('eyes', ...[1, -1].flatMap((s) => [
        plate([[s * 0.5, 0.11, 0.7], [s * 0.475, 0.11, 0.86], [s * 0.43, 0.27, 0.85], [s * 0.45, 0.29, 0.73]], 0.09, INK),
        block(0.04, 0.055, 0.05, WHITE, s * 0.515, 0.23, 0.81),
      ])),
      ...both('armL', (s) => [plate([[s * 0.44, -0.24, 0.5], [s * 0.48, -0.28, 0.2], [s * 1.08, -0.42, -0.14], [s * 1.14, -0.42, 0.06]], 0.09, (_, n) => (n.y < 0 ? SEA.pale : SEA.mid))]),
      part('tail', ...[1, -1].map((s) => plate([[0, 0.03, -1.3], [s * 0.5, 0.05, -1.62], [s * 0.66, 0.06, -1.9], [s * 0.3, 0.04, -1.82], [0, 0.03, -1.68]], 0.07, (_, n) => (n.y < 0 ? SEA.pale : SEA.mid)))),
    ],
    at: { body: [0, 0, 0], rump: [0, 0, -0.2], head: [0, 0, 0.6], eyes: [0, 0.18, 0.78], ...mirror('arm', [0.46, -0.26, 0.34]), ...mirror('leg', [0.2, 0, -0.5]), tail: [0, 0.03, -1.35], tip: [0, 0.03, -1.6], ...mirror('ear', [0.2, 0.2, 0.6]) } as Body['at'],
    on: { tail: 'rump', tip: 'tail' },
    // Its breath: a jet that falls open in five tongues, each with its drop.
    toys: [join([limb([[0, 0, 0, 0.05], [0, 0.5, 0, 0.07], [0, 0.95, 0, 0.1]], () => 0xe4f6ff, 5), ...[0, 1, 2, 3, 4].flatMap((k) => {
      const [x, z] = [Math.sin(k * 1.257), Math.cos(k * 1.257)];
      return [limb([[0, 0.82, 0, 0.09], [x * 0.16, 1.12, z * 0.16, 0.085], [x * 0.36, 1.04, z * 0.36, 0.06], [x * 0.47, 0.8, z * 0.47, 0.02]], () => WHITE, 4), block(0.09, 0.1, 0.09, WHITE, x * 0.52, 0.6 - 0.07 * (k % 3), z * 0.52)];
    })])],
  };
}

export const BREEDS: Readonly<Record<BeastKind, () => Body>> = { fox, owl, bear, dragon, whale };
/** How many young each family has on a computer and on a phone, and how big each is. */
export const FAMILY: Readonly<Record<BeastKind, { readonly sizes: readonly number[]; readonly low: number }>> = {
  fox: { sizes: [1, 0.86, 0.92], low: 2 },
  owl: { sizes: [0.94, 0.8], low: 2 },
  bear: { sizes: [1.18, 1.02], low: 2 },
  dragon: { sizes: [1.08, 0.94], low: 2 },
  whale: { sizes: [1.1, 0.92], low: 2 },
};

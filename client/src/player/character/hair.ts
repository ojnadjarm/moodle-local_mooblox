import type { BufferGeometry } from 'three';
import { block as slab } from '../../world/loft';
import { block, box, mirrored, shade, type HatTag, type Part } from './parts';
import { ball, body, chunk, lock, mesh, strand, within, type Half, type P3 } from './shapes';

const TOP = 2.7;
const FRINGE = 2.44;

/** A hairstyle: `draw` in a hair colour, `tie` for what holds it (bands, beads, a hem). */
export interface Hairstyle {
  readonly draw: (c: number, tie: number) => Part[];
  /** The part that dipped tips colour. */
  readonly tips: Half;
  /** Cloth over the hair, and how far it stands off the head at the ears (m): the brows keep their own colour. */
  readonly wrap?: number | undefined;
  /** Seen from behind on its tile, its tips too, and tips that hang low. */
  readonly behind: boolean;
  readonly tipsBehind: boolean;
  readonly tipsLow: boolean;
  /** Stands high over the head: its tile looks from further away. */
  readonly tall: boolean;
}

/** Shell over the head top and forehead down to the fringe line. */
function cap(c: number, t: number, front = 0.4 + t): Part[] {
  return [box('head', -0.4 - t, 0.4 + t, FRINGE + (t < 0.04 ? 0.06 : 0), TOP + t, -0.4 - t, front, c, 'crown')];
}

function back(c: number, t: number, y0: number, half = 0.4 + t): Part[] {
  return [box('head', -half, half, y0, FRINGE + 0.08, -0.4 - t, -0.4, c)];
}

/** Side panels from `y0` up to the fringe line, ending at `front` (stays behind the glasses hinge). */
function sides(c: number, t: number, y0: number, front: number): Part[] {
  return mirrored((s) => [box('head', s > 0 ? 0.4 : -0.4 - t, s > 0 ? 0.4 + t : -0.4, y0, FRINGE + 0.08, -0.4 - t, front, c)]);
}

function short(c: number): Part[] {
  return [...cap(c, 0.05), ...back(c, 0.05, 2.0), ...sides(c, 0.05, 2.3, 0.12)];
}

function cube(x: number, y: number, z: number, size: number, c: number, tag?: HatTag): Part {
  const h = size / 2;
  return box('head', x - h, x + h, y - h, y + h, z - h, z + h, c, tag);
}

/** Hair round the head that shows below a hat's brim. */
const underHat = (c: number): Part => block('head', -0.422, 0.422, 2.48, TOP - 0.01, -0.422, 0.422, c, 0.09, 'underhat');

/** The rounded shell of the newer styles: crown, back down to `low`, sides down to `side` and forward to `front`. */
function shell(c: number, { t = 0.06, low = 2.0, side = 2.2, front = 0.1 } = {}): Part[] {
  return [
    block('head', -0.404 - t, 0.404 + t, 2.46, TOP + t, -0.404 - t, 0.4 + t, c, 0.1, 'crown'),
    underHat(c),
    box('head', -0.396 - t, 0.396 + t, low, 2.52, -0.4 - t, -0.4, c),
    ...mirrored((s) => [box('head', s > 0 ? 0.4 : -0.4 - t, s > 0 ? 0.4 + t : -0.4, side, 2.5, -0.4 - t, front, c)]),
  ];
}

/** Locks over the forehead: [x, tip height, width, lean]; none comes down to the brows. */
const fringe = (c: number, locks: readonly (readonly [number, number, number, number?])[], z = 0.47): Part[] =>
  locks.map(([x, tip, w, lean = 0], i) => chunk(w, 2.72 - tip, 0.08, i % 2 ? shade(c, 0.92) : c, [x, (2.72 + tip) / 2, z], 0.45, lean, 'crown'));

/** A plait along `path`: blocks in two tones. */
const plait = (path: readonly P3[], size: number, c: number, tag?: HatTag): Part[] =>
  path.map((at, i) => chunk(size * (i % 2 ? 0.86 : 1), size, size * (i % 2 ? 0.86 : 1), i % 2 ? shade(c, 0.82) : c, at, 0.8, 0, tag));

/** A thin braid with beads near its end. */
const beaded = (path: readonly P3[], r: number, c: number, tie: number, tag?: HatTag): Part[] => {
  const [x, y, z] = path[path.length - 1]!;
  return [strand(path.map(([a, b, d], i) => [a, b, d, i === path.length - 1 ? r * 0.7 : r] as const), c, tag), chunk(r * 2.3, 0.08, r * 2.3, tie, [x, y + 0.1, z], 1, 0, tag), chunk(r * 2, 0.06, r * 2, shade(tie, 1.35), [x, y, z], 0.8, 0, tag)];
};

const each = <T>(list: readonly T[], make: (item: T, i: number) => Part | Part[]): Part[] => list.flatMap(make);

const DRAW = {
  buzz: (c) => [...cap(c, 0.025), ...back(c, 0.025, 2.1), ...sides(c, 0.025, 2.3, 0.1)],
  short,
  spiky: (c) => [
    ...short(c),
    ...[-0.24, 0, 0.24].flatMap((x, i) =>
      [-0.2, 0.15].map((z, j) => ({
        kind: 'spike' as const,
        bone: 'head' as const,
        min: [x - 0.13, TOP + 0.04, z - 0.13] as const,
        max: [x + 0.13, TOP + 0.04, z + 0.13] as const,
        apex: [x + (i - 1) * 0.08, TOP + 0.3 - j * 0.05, z - 0.1] as const,
        colour: c,
        tag: 'crown' as const,
      })),
    ),
  ],
  curly: (c) => {
    const curls: Part[] = [];
    for (let i = 0; i < 5; i++) curls.push(cube(-0.36 + i * 0.18, FRINGE + 0.05, 0.45, 0.13, c, 'crown'));
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) curls.push(cube(-0.27 + i * 0.27, TOP + 0.06, -0.27 + j * 0.27, 0.14, shade(c, 0.92), 'crown'));
    for (const s of [1, -1]) for (let k = 0; k < 3; k++) curls.push(cube(s * 0.45, 2.36 - k * 0.12, -0.08 - k * 0.12, 0.13, c));
    for (let i = 0; i < 4; i++) curls.push(cube(-0.3 + i * 0.2, 2.1, -0.45, 0.14, shade(c, 0.92)));
    return [...cap(c, 0.05), ...back(c, 0.05, 2.0), ...sides(c, 0.05, 2.2, 0.06), ...curls];
  },
  afro: (c) => [
    box('head', -0.56, 0.56, FRINGE, 2.98, -0.56, 0.47, c, 'crown'),
    box('head', -0.46, 0.46, 2.98, 3.06, -0.46, 0.38, shade(c, 0.95), 'crown'),
    box('head', -0.56, 0.56, 2.0, FRINGE, -0.58, -0.4, c),
    ...mirrored((s) => [box('head', s > 0 ? 0.4 : -0.58, s > 0 ? 0.58 : -0.4, 2.06, FRINGE, -0.56, 0.12, c)]),
  ],
  bob: (c) => [...cap(c, 0.06), ...back(c, 0.07, 1.98), ...sides(c, 0.07, 1.98, 0.14)],
  long: (c) => [
    ...cap(c, 0.06),
    ...back(c, 0.07, 1.9),
    ...sides(c, 0.07, 1.9, 0.12),
    box('head', -0.36, 0.36, 1.4, 1.9, -0.47, -0.34, shade(c, 0.94)),
  ],
  ponytail: (c) => [
    ...cap(c, 0.05),
    ...back(c, 0.05, 2.1),
    ...sides(c, 0.05, 2.25, 0.12),
    box('head', -0.1, 0.1, 2.36, 2.5, -0.5, -0.45, shade(c, 0.7)),
    box('head', -0.09, 0.09, 2.0, 2.4, -0.62, -0.47, c),
    box('head', -0.07, 0.07, 1.78, 2.0, -0.6, -0.48, shade(c, 0.94)),
  ],
  buns: (c) => [...short(c), cube(0.3, TOP + 0.16, -0.05, 0.24, c, 'crown'), cube(-0.3, TOP + 0.16, -0.05, 0.24, c, 'crown')],
  braids: (c) => [
    ...cap(c, 0.05),
    ...back(c, 0.05, 2.0),
    ...sides(c, 0.05, 2.25, 0.12),
    ...mirrored((s) => {
      const out: Part[] = [];
      for (let k = 0; k < 5; k++) out.push(cube(s * (0.2 + (k % 2 ? 0.02 : -0.02)), 1.94 - k * 0.12, -0.48, 0.14, k % 2 ? shade(c, 0.88) : c));
      out.push(cube(s * 0.2, 1.34, -0.48, 0.08, shade(c, 0.6)));
      return out;
    }),
  ],
  mohawk: (c) => [
    ...cap(shade(c, 0.85), 0.02),
    ...back(shade(c, 0.85), 0.02, 2.1),
    box('head', -0.08, 0.08, TOP + 0.02, TOP + 0.24, -0.38, 0.32, c, 'crown'),
    box('head', -0.08, 0.08, 2.3, TOP + 0.02, -0.5, -0.4, c),
  ],
  bald: () => [],
  pixie: (c) => [
    ...shell(c, { t: 0.05, low: 2.12, side: 2.3, front: 0.06 }),
    ...fringe(c, [[0.3, 2.47, 0.24, 0.25], [0.1, 2.44, 0.26, 0.3], [-0.12, 2.43, 0.28, 0.35], [-0.33, 2.44, 0.22, 0.35]]),
    ...mirrored((s) => each([[0.07, 2.14], [-0.12, 2.06], [-0.32, 2.0]] as const, ([z, y], i) => lock([s * 0.42, 2.44, z - 0.05], [s * 0.44, 2.3, z - 0.02], [s * 0.43, y, z + 0.04], 0.1, i % 2 ? shade(c, 0.92) : c))),
    ...each([[-0.2, -0.1], [0.05, 0.1], [0.22, -0.2], [0, -0.3]] as const, ([x, z], i) => lock([x, 2.72, z], [x + 0.04, 2.84, z - 0.04], [x + 0.16, 2.88, z - 0.1], 0.13, i % 2 ? shade(c, 0.92) : c, 'crown')),
  ],
  hero: (c) => [
    ...shell(c, { t: 0.05, low: 2.1, side: 2.25, front: 0.08 }),
    ...each([
      [[0, 2.7, 0.2], [0.02, 3.0, 0.24], [0.1, 3.3, 0.12]], [[-0.26, 2.7, 0.16], [-0.36, 2.96, 0.16], [-0.5, 3.18, 0.04]], [[0.28, 2.7, 0.16], [0.4, 2.94, 0.16], [0.6, 3.12, 0.04]],
      [[0, 2.7, -0.14], [0, 3.05, -0.2], [-0.06, 3.42, -0.38]], [[-0.3, 2.64, -0.2], [-0.52, 2.88, -0.28], [-0.78, 3.06, -0.42]], [[0.3, 2.64, -0.2], [0.54, 2.86, -0.28], [0.8, 3.0, -0.42]],
      [[0, 2.62, -0.36], [0.02, 2.86, -0.6], [0.04, 3.02, -0.86]],
    ] as const, ([a, b, d], i) => lock(a, b, d, 0.23, i % 2 ? shade(c, 0.9) : c, 'crown')),
    ...each([[[-0.3, 2.4, -0.36], [-0.5, 2.46, -0.56], [-0.72, 2.5, -0.74]], [[0.3, 2.4, -0.36], [0.5, 2.44, -0.56], [0.72, 2.46, -0.74]], [[0, 2.3, -0.4], [0, 2.3, -0.6], [0.02, 2.24, -0.82]]] as const, ([a, b, d], i) => lock(a, b, d, 0.2, i === 2 ? c : shade(c, 0.9))),
    ...fringe(c, [[0.24, 2.44, 0.26, 0.12], [0, 2.42, 0.24], [-0.24, 2.44, 0.26, -0.12]]),
  ],
  quiff: (c) => [
    ...shell(shade(c, 0.8), { t: 0.03, low: 2.1, side: 2.24, front: 0.14 }),
    ...each([[-0.3, 0, 0.15], [-0.1, 0.1, 0.18], [0.12, 0.17, 0.19], [0.31, 0.06, 0.15]] as const, ([x, up, w], i) => {
      const tone = i % 2 ? shade(c, 0.9) : c;
      return body([{ x: x * 0.7, z: -0.45 - i * 0.008, y: 2.7, w: w * 0.8, h: 0.07 }, { x: x * 0.85, z: -0.1, y: 2.76 + up * 0.4, w, h: 0.12 }, { x, z: 0.26, y: 2.8 + up * 0.8, w, h: 0.17 + up * 0.4 }, { x: x + 0.05, z: 0.47, y: 2.86 + up, w: w * 0.8, h: 0.14 + up * 0.3 }, { x: x + 0.1, z: 0.53, y: 3.0 + up * 1.3, w: w * 0.4, h: 0.04 }], tone, 'crown');
    }),
  ],
  swoop: (c) => [
    ...shell(shade(c, 0.8), { t: 0.025, low: 2.1, side: 2.24, front: 0.12 }),
    ...each([-0.2, 0.06, 0.32], (x, i) => body([{ z: -0.46 - i * 0.008, y: 2.68 + i * 0.05, w: 0.17, h: 0.14, x }, { z: 0, y: 2.76 + i * 0.07, w: 0.18, h: 0.16, x }, { z: 0.49 + i * 0.008, y: 2.7 + i * 0.06, w: 0.17, h: 0.13, x }], i % 2 ? shade(c, 0.92) : c, 'crown')),
    ...each([[-0.16, 2.64, 0.36], [0.08, 2.63, 0.4], [0.34, 2.6, 0.36]] as const, ([x, y, w], i) => chunk(w, 0.2, 0.09, i % 2 ? shade(c, 0.92) : c, [x, y, 0.49 + i * 0.015], 0.8, -0.3, 'crown')),
    ...each([[0.24, 1.98], [0.02, 1.94], [-0.2, 1.96], [-0.4, 2.02]] as const, ([z, y], i) =>
      lock([0.44, 2.72, z], [0.56, 2.36, z + 0.02], [0.66, y, z + 0.06], 0.19, i % 2 ? shade(c, 0.92) : c)),
  ],
  hightop: (c) => [
    ...shell(shade(c, 1.25), { t: 0.025, low: 2.1, side: 2.22, front: 0.14 }),
    chunk(0.9, 0.42, 0.88, c, [0, 2.86, 0], 0.92, 0, 'crown'),
    ...each(Array.from({ length: 9 }, (_, i) => i), (i) => {
      const up = [0.12, 0.2, 0.09, 0.24, 0.15, 0.2, 0.1, 0.22, 0.14][i]!;
      return chunk(0.29, 0.1 + up, 0.28, i % 2 ? shade(c, 1.18) : c, [((i % 3) - 1) * 0.31, 3.05 + up / 2, (Math.floor(i / 3) - 1) * 0.3], 1, 0, 'crown');
    }),
  ],
  topknot: (c, tie) => [
    ...shell(c, { t: 0.045, low: 2.1, side: 2.24, front: 0.12 }),
    ...each([-0.27, -0.09, 0.09, 0.27], (x) => box('head', x - 0.012, x + 0.012, TOP + 0.045, TOP + 0.052, -0.3, 0.42, shade(c, 0.7), 'crown')),
    chunk(0.24, 0.12, 0.24, tie, [0, 2.79, -0.12], 1, 0, 'crown'),
    ball([0, 3.02, -0.12], 0.21, c, 1, 'crown'),
    ball([0, 2.26, -0.54], 0.16, c, 1, 'underhat'),
  ],
  mop: (c) => [
    ...shell(c, { t: 0.03, low: 2.1, side: 2.3, front: 0 }),
    ...each([[-0.36, 2.72, 0.28, 0.2], [-0.1, 2.78, 0.34, 0.22], [0.2, 2.76, 0.33, 0.21], [0.42, 2.68, 0.24, 0.18], [-0.48, 2.64, 0, 0.2], [0.5, 2.62, -0.04, 0.2], [-0.25, 2.92, 0, 0.24], [0.15, 2.95, -0.02, 0.26], [0, 2.8, -0.34, 0.26], [0.36, 2.84, -0.2, 0.2]] as const, ([x, y, z, r], i) =>
      ball([x, y, z], r, i % 3 ? c : shade(c, 1.14), i < 3 || i === 6 || i === 7 ? 1 : 0, 'crown')),
    ...each([[-0.47, 2.4, -0.2, 0.18], [0.47, 2.38, -0.22, 0.18], [-0.3, 2.4, -0.42, 0.22], [0.3, 2.4, -0.42, 0.22], [0, 2.22, -0.44, 0.22]] as const, ([x, y, z, r], i) => ball([x, y, z], r, i % 2 ? c : shade(c, 1.14), 0)),
  ],
  puffs: (c, tie) => [
    ...shell(c, { t: 0.03, low: 2.05, side: 2.2, front: 0.12 }),
    ...mirrored((s) => [
      ball([s * 0.55, 2.98, -0.08], 0.37, c, 1, 'crown'),
      strand([[s * 0.32, 2.66, -0.06, 0.2], [s * 0.42, 2.8, -0.07, 0.2]], tie, 'crown', 7),
      ball([s * 0.62, 2.22, -0.2], 0.26, c, 1, 'underhat'),
    ]),
  ],
  cornrows: (c, tie) => [
    ...each([-0.33, -0.2, -0.067, 0.067, 0.2, 0.33], (x, i) => {
      const tone = i % 2 ? shade(c, 0.88) : c;
      return [box('head', x - 0.045, x + 0.045, TOP, TOP + 0.06, -0.45, 0.4, tone, 'crown'), box('head', x - 0.045, x + 0.045, 2.56, TOP + 0.06, 0.4, 0.45, tone, 'crown'), box('head', x - 0.045, x + 0.045, 2.02, TOP, -0.46, -0.4, tone), ...beaded([[x, 2.04, -0.46], [x * 1.05, 1.86, -0.47], [x * 1.05, 1.68, -0.48]], 0.045, tone, tie)];
    }),
    ...mirrored((s) => each([2.62, 2.48], (y, i) => box('head', s > 0 ? 0.4 : -0.45, s > 0 ? 0.45 : -0.4, y - 0.045, y + 0.045, -0.4, 0.3 - i * 0.14, i ? shade(c, 0.88) : c))),
  ],
  locs: (c) => [
    ...shell(c, { t: 0.05, low: 2.1, side: 2.3, front: 0.08 }),
    ...each([[-0.32, 0.3], [-0.12, 0.36], [0.1, 0.34], [0.32, 0.3]] as const, ([x, z], i) => strand([[x * 0.6, 2.78, z - 0.24, 0.08], [x * 1.05, 2.8, z + 0.08, 0.085], [x * 1.12, 2.53, z + 0.17, 0.07]], i % 2 ? shade(c, 0.86) : c, 'crown')),
    ...mirrored((s) => each([0.06, -0.14, -0.34], (z, i) => strand([[s * 0.36, 2.66, z, 0.07], [s * 0.54, 2.56, z, 0.085], [s * (0.58 - i * 0.02), 2.0 + (i % 2) * 0.08, z + 0.02, 0.06]], i % 2 ? shade(c, 0.86) : c))),
    ...each([-0.3, -0.1, 0.1, 0.3], (x, i) => strand([[x, 2.66, -0.36, 0.07], [x * 1.05, 2.56, -0.54, 0.085], [x * 1.1, 1.98 - (i % 2) * 0.1, -0.54, 0.06]], i % 2 ? shade(c, 0.86) : c)),
  ],
  boxbraids: (c, tie) => [
    ...shell(c, { t: 0.045, low: 2.1, side: 2.25, front: 0.08 }),
    box('head', -0.012, 0.012, TOP + 0.045, TOP + 0.052, -0.4, 0.44, shade(c, 0.6), 'crown'),
    ...mirrored((s) => [
      ...each([[0.19, 1.42], [0.06, 1.5]] as const, ([z, y], i) => beaded([[s * 0.47, 2.62, z - 0.04], [s * (0.5 + i * 0.05), 2.1, z + 0.06], [s * (0.49 + i * 0.07), 1.92, 0.3 - i * 0.06], [s * (0.35 + i * 0.13), y, 0.43 - i * 0.14]], 0.055, i ? shade(c, 0.84) : c, tie)),
      ...each([-0.1, -0.28], (z, i) => beaded([[s * 0.47, 2.6, z], [s * 0.52, 2.2, z], [s * 0.53, 1.97, z - 0.02]], 0.055, i ? c : shade(c, 0.84), tie)),
    ]),
    ...each([-0.32, -0.16, 0, 0.16, 0.32], (x, i) => beaded([[x, 2.6, -0.46], [x * 1.05, 2.0, -0.48], [x * 1.08, 1.3 + (i % 2) * 0.12, -0.5]], 0.06, i % 2 ? shade(c, 0.84) : c, tie)),
  ],
  highbraids: (c, tie) => [
    ...shell(c, { t: 0.03, low: 2.2, side: 2.25, front: 0.12 }),
    ...each([-0.28, -0.14, 0, 0.14, 0.28], (x) => box('head', x - 0.013, x + 0.013, TOP + 0.03, TOP + 0.036, -0.38, 0.4, shade(c, 0.6), 'crown')),
    chunk(0.34, 0.12, 0.34, tie, [0, 2.79, -0.12], 0.85, 0, 'crown'),
    ball([0, 2.94, -0.12], 0.19, c, 0, 'crown'),
    ...each([[0.6, 2.06, 0.06], [0.68, 2.0, -0.16], [0.46, 1.74, -0.56], [0.26, 1.52, -0.62], [0.06, 1.62, -0.64], [-0.14, 1.5, -0.62]] as const, ([x, y, z], i) =>
      beaded([[0.02, 2.96, -0.14], [x * 0.6 + 0.05, 3.03 - i * 0.012, z * 0.6 - 0.05], [x - 0.03, 2.74, z - 0.02], [x, y, z]], 0.07, i % 2 ? shade(c, 0.84) : c, tie, 'crown')),
    ...each([-0.2, 0, 0.2], (x, i) => beaded([[x * 0.4, 2.26, -0.46], [x, 1.9, -0.52], [x * 1.1, 1.5, -0.54]], 0.065, i % 2 ? shade(c, 0.84) : c, tie, 'underhat')),
  ],
  hime: (c) => [
    ...shell(c, { t: 0.06, low: 1.95, side: 2.0, front: 0.08 }),
    ...each([-0.36, -0.18, 0, 0.18, 0.36], (x, i) => box('head', x - 0.09, x + 0.09, 2.43, 2.7, 0.44, 0.51, i % 2 ? shade(c, 0.94) : c, 'crown')),
    ...mirrored((s) => [box('head', s > 0 ? 0.425 : -0.51, s > 0 ? 0.51 : -0.425, 1.97, 2.56, 0.08, 0.36, shade(c, 0.94))]),
    ...each([-0.3, -0.1, 0.1, 0.3], (x, i) => box('head', x - 0.1, x + 0.1, 1.2, 2.0, -0.5, -0.4, i % 2 ? shade(c, 0.92) : c)),
  ],
  waves: (c) => [
    ...shell(c, { t: 0.06, low: 1.95, side: 2.1, front: 0.06 }),
    ...mirrored((s) => [
      ...each([0.13, 0.33], (x, i) => chunk(0.3, 0.2, 0.09, i ? shade(c, 0.94) : c, [s * x, 2.64 - i * 0.05, 0.47 + i * 0.01], 0.75, s * -0.3, 'crown')),
      strand([[s * 0.4, 2.66, 0.2, 0.13], [s * 0.53, 2.38, 0.24, 0.13], [s * 0.53, 2.08, 0.22, 0.12], [s * 0.56, 1.92, 0.4, 0.13], [s * 0.46, 1.68, 0.5, 0.14], [s * 0.42, 1.44, 0.54, 0.11], [s * 0.36, 1.28, 0.55, 0.05]], c, undefined, 5),
      strand([[s * 0.42, 2.64, -0.14, 0.13], [s * 0.57, 2.34, -0.14, 0.14], [s * 0.56, 2.05, -0.2, 0.1]], shade(c, 0.92), undefined, 5),
    ]),
    ...each([-0.32, -0.11, 0.11, 0.32], (x, i) => strand([[x, 2.4, -0.46, 0.13], [x + 0.05, 2.0, -0.52, 0.15], [x - 0.03, 1.66, -0.56, 0.15], [x + 0.03, 1.36, -0.61, 0.09]], i % 2 ? shade(c, 0.92) : c, undefined, 5)),
  ],
  shag: (c) => [
    ...shell(c, { t: 0.05, low: 2.0, side: 2.2, front: 0.02 }),
    ...fringe(c, [[0.28, 2.45, 0.22, -0.1], [0.09, 2.43, 0.22, 0.12], [-0.1, 2.45, 0.22, -0.12], [-0.29, 2.43, 0.22, 0.1]]),
    ...each([[-0.24, 0.16], [0.22, 0.14], [0, -0.05], [-0.26, -0.22], [0.27, -0.24]] as const, ([x, z], i) => lock([x, 2.7, z], [x * 1.3, 2.9, z - 0.06], [x * 1.7, 3.0, z - 0.2], 0.17, i % 2 ? shade(c, 0.9) : c, 'crown')),
    ...mirrored((s) => each([[-0.08, 2.0], [-0.3, 1.96]] as const, ([z, y], i) => lock([s * 0.42, 2.4, z], [s * 0.55, 2.2, z - 0.04], [s * 0.66, y, z - 0.08], 0.14, i ? shade(c, 0.9) : c))),
    ...each([[-0.32, 1.52], [-0.11, 1.36], [0.11, 1.44], [0.32, 1.54]] as const, ([x, y], i) => lock([x, 2.2, -0.44], [x * 1.1, 1.84, -0.5], [x * 1.4, y, -0.64], 0.16, i % 2 ? shade(c, 0.9) : c)),
  ],
  pigtails: (c, tie) => {
    const tail = (s: number, y: number, tag: HatTag): Part[] => [
      strand([[s * 0.42, y - 0.03, -0.08, 0.13], [s * 0.54, y + 0.03, -0.08, 0.13]], tie, tag, 6),
      strand([[s * 0.52, y + 0.03, -0.08, 0.1], [s * 0.68, y + 0.03, -0.08, 0.17], [s * 0.79, y - 0.2, -0.08, 0.18], [s * 0.84, y - 0.42, -0.08, 0.14], [s * 0.9, y - 0.62, -0.08, 0.03]], c, tag, 6),
    ];
    return [
      ...shell(c, { t: 0.05, low: 2.3, side: 2.3, front: 0.1 }),
      ...fringe(c, [[0.28, 2.45, 0.26, 0.1], [0.05, 2.43, 0.24], [-0.17, 2.45, 0.24, -0.1], [-0.34, 2.44, 0.18, -0.1]]),
      ...mirrored((s) => [...tail(s, 2.64, 'crown'), ...tail(s, 2.5, 'underhat')]),
    ];
  },
  sidebraid: (c, tie) => [
    ...shell(c, { t: 0.06, low: 1.95, side: 2.05, front: 0.1 }),
    ...fringe(c, [[0.3, 2.46, 0.26, 0.2], [0.08, 2.48, 0.26, 0.2], [-0.14, 2.45, 0.28, -0.2], [-0.35, 2.43, 0.2, -0.2]]),
    ...plait([[-0.52, 2.03, 0.05], [-0.54, 1.92, 0.24], [-0.51, 1.78, 0.38], [-0.44, 1.63, 0.43], [-0.4, 1.48, 0.44], [-0.38, 1.33, 0.44]], 0.21, c),
    chunk(0.14, 0.08, 0.14, tie, [-0.37, 1.21, 0.44]),
    lock([-0.37, 1.18, 0.44], [-0.36, 1.1, 0.45], [-0.35, 0.98, 0.45], 0.09, c),
  ],
  crownbraid: (c, tie) => [
    ...shell(c, { t: 0.04, low: 2.05, side: 2.2, front: 0.1 }),
    ...each(Array.from({ length: 18 }, (_, i) => (i / 18) * Math.PI * 2), (a, i) => mesh(ringBead(a, i % 2 ? shade(c, 0.78) : c), 'crown')),
    ...each([[0.36, 0.42], [0.16, 0.54], [0.47, 0.24]] as const, ([x, z], i) => [ball([x, 2.86 - i * 0.03, z], 0.1, tie, 0, 'crown'), ball([x * 1.08, 2.9 - i * 0.03, z + 0.07], 0.045, 0xfff3c4, 0, 'crown')]),
    ball([0, 2.12, -0.5], 0.17, c, 0),
  ],
  headscarf: (c, tie) => {
    const deep = shade(c, 0.86);
    return [
      block('head', -0.48, 0.48, 2.46, 2.8, -0.52, 0.47, c, 0.14, 'crown'),
      underHat(c),
      box('head', -0.49, 0.49, 1.93, 2.5, -0.54, -0.4, c),
      ...mirrored((s) => [box('head', s > 0 ? 0.4 : -0.5, s > 0 ? 0.5 : -0.4, 1.93, 2.5, -0.46, 0.45, c), box('head', s > 0 ? 0.4 : -0.45, s > 0 ? 0.45 : -0.4, 1.93, 2.48, 0.45, 0.475, tie)]),
      box('head', -0.4, 0.4, 2.46, 2.5, 0.47, 0.485, tie),
      body([{ z: -0.7, y: 2.36, w: 0.3, h: 0.2 }, { z: -0.5, y: 2.4, w: 0.42, h: 0.3 }], deep),
      body([{ z: -0.42, y: 1.86, w: 0.5, h: 0.14 }, { z: 0.1, y: 1.84, w: 0.53, h: 0.13 }, { z: 0.45, y: 1.82, w: 0.42, h: 0.11 }], c, undefined, 'torso'),
      { ...chunk(0.34, 0.66, 0.1, deep, [-0.24, 1.55, 0.4], 1.05, 0.06), bone: 'torso' },
      { ...chunk(0.36, 0.06, 0.11, tie, [-0.22, 1.24, 0.4], 1, 0.06), bone: 'torso' },
    ];
  },
  turban: (c, tie) => {
    const deep = shade(c, 0.86);
    return [
      block('head', -0.47, 0.47, 2.46, 2.74, -0.5, 0.46, c, 0.14, 'crown'),
      underHat(c),
      box('head', -0.45, 0.45, 2.2, 2.5, -0.47, -0.4, deep),
      ...mirrored((s) => [box('head', s > 0 ? 0.4 : -0.46, s > 0 ? 0.46 : -0.4, 2.36, 2.5, -0.47, 0.2, deep)]),
      block('head', -0.52, 0.52, 2.6, 2.84, -0.55, 0.5, deep, 0.2, 'crown'),
      block('head', -0.48, 0.48, 2.82, 2.98, -0.5, 0.45, c, 0.2, 'crown'),
      block('head', -0.34, 0.34, 2.96, 3.06, -0.36, 0.3, deep, 0.16, 'crown'),
      ...each([0, 1, 2], (i) => mirrored((s) => [chunk(0.46, 0.11, 0.08, i % 2 ? deep : c, [s * 0.18, 2.59 + i * 0.125, 0.5 - i * 0.012 + s * 0.003], 1, s * 0.3, 'crown')])),
      chunk(0.2, 0.1, 0.05, tie, [0, 2.5, 0.48], 0.2, 0, 'crown'),
    ];
  },
} satisfies Record<string, Hairstyle['draw']>;

/** One strand of the braid that goes round the head, at angle `a`. */
function ringBead(a: number, colour: number): BufferGeometry {
  const out = 0.47 / Math.max(Math.abs(Math.sin(a)), Math.abs(Math.cos(a))) ** 0.55;
  return slab(0.27, 0.17, 0.2, colour, 0, 0, 0, 0.85).rotateZ(0.5).rotateY(a).translate(Math.sin(a) * out, 2.7, Math.cos(a) * out);
}

const above = (y: number): Half => [0, 1, 0, y];
const below = (y: number): Half => [0, -1, 0, -y];
const inFront = (z: number): Half => [0, 0, 1, z];

const TIPS: Readonly<Record<keyof typeof DRAW, Half>> = {
  buzz: inFront(0.2), short: inFront(0.2), pixie: inFront(0.2), spiky: above(2.84), hero: above(3.0), quiff: [0, 0.6, 0.8, 2.1], swoop: [1, -0.5, 0, -0.55], hightop: above(3.1), mohawk: above(2.84),
  topknot: above(2.92), curly: above(2.72), mop: above(2.86), afro: above(2.82), puffs: above(3.0), cornrows: below(2.0), locs: below(2.3), boxbraids: below(1.75), highbraids: below(2.2), bob: below(2.18),
  hime: below(2.15), long: below(1.7), waves: below(1.75), shag: below(2.1), ponytail: below(2.08), pigtails: below(2.3), buns: above(2.76), braids: below(1.72), sidebraid: below(1.56), crownbraid: inFront(0.3),
  headscarf: below(1.6), turban: above(2.82), bald: above(9),
};
const WRAPS: Partial<Record<string, number>> = { headscarf: 0.08, turban: 0 };
const BEHIND = ['long', 'ponytail', 'braids'];
const TIPS_BEHIND = [...BEHIND, 'cornrows', 'highbraids'];
const TIPS_LOW = ['long', 'braids', 'waves', 'boxbraids', 'sidebraid', 'headscarf'];
const TALL = ['hero', 'hightop', 'topknot', 'puffs', 'highbraids', 'mop'];

/** Hairstyles by id; every style is solid parts, clear of the face, eyes and glasses. */
export const HAIRSTYLES: Readonly<Record<string, Hairstyle>> = Object.fromEntries(
  Object.entries(DRAW).map(([id, draw]) => [id, { draw, tips: TIPS[id as keyof typeof DRAW], wrap: WRAPS[id], behind: BEHIND.includes(id), tipsBehind: TIPS_BEHIND.includes(id), tipsLow: TIPS_LOW.includes(id), tall: TALL.includes(id) }]),
);

const LEFT: Half = [-1, 0, 0, 0];
const opposite = (h: Half): Half => [-h[0], -h[1], -h[2], -h[3]];

/** The hair of style `id` in `colour`, with a `second` colour on its tips or on one half, as it is under a hat or without. */
export function hairParts(id: string, colour: number, second: number, tips: string, hat: boolean): Part[] {
  const style = HAIRSTYLES[id]!;
  const worn = (c: number) => style.draw(c, second).filter((p) => p.kind === 'quad' || !p.tag || (p.tag === 'underhat') === hat);
  if (tips === 'none') return worn(colour);
  const half = tips === 'split' ? LEFT : style.tips;
  return [...within(worn(colour), opposite(half)), ...within(worn(second), half)];
}

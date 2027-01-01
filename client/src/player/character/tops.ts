import { accent, block, box, mirrored, shade, type Part } from './parts';
import { bands, chunk, drape, onBone, type P3 } from './shapes';

/** A top of its own cut, from its cloth and trim colours. */
interface Top {
  /** Where its sleeves begin (m). */
  readonly sleeve: number;
  /** How far it stands off the body, front and back (m). */
  readonly thick: number;
  /** Opens down the front: a picture goes small on the chest and big on the back. */
  readonly opens?: boolean;
  /** Hangs over the legs: a short skirt shows below it, and the waist is covered. */
  readonly skirted?: boolean;
  readonly draw: (c: number, second: number) => Part[];
}

const HAND = 0.96;

const torso = (c: number, g: number, y0 = 1.0, y1 = 1.9): Part => block('torso', -0.4 - g, 0.4 + g, y0, y1, -0.3 - g, 0.3 + g, c, 0.07 + g);
const sleeves = (c: number, y0: number, y1: number, g: number): Part[] =>
  mirrored((s) => [block(s > 0 ? 'arm-left' : 'arm-right', (s > 0 ? 0.4 : -0.8) - g, (s > 0 ? 0.8 : -0.4) + g, y0, y1, -0.3 - g, 0.1 + g, c, 0.06 + g)]);

export const TOPS: Readonly<Record<string, Top>> = {
  layered: {
    sleeve: HAND,
    thick: 0.035,
    draw: (c, second) => [
      torso(c, 0.035, 0.94),
      torso(shade(c, 0.86), 0.042, 0.94, 0.98),
      box('torso', -0.18, 0.18, 1.84, 1.9, 0.33, 0.35, shade(c, 0.78)),
      ...sleeves(c, 1.44, 1.91, 0.04),
      ...sleeves(shade(c, 0.86), 1.44, 1.48, 0.047),
      ...mirrored((s) => [bands(s > 0 ? 'arm-left' : 'arm-right', s > 0 ? [0.4, 0.8, -0.3, 0.1] : [-0.8, -0.4, -0.3, 0.1], 0.06, [HAND, 1.08, 1.2, 1.32, 1.46], [second, accent(second), second, accent(second)], true)]),
    ],
  },
  varsity: {
    sleeve: HAND,
    thick: 0.02,
    opens: true,
    draw: (c, second) => [
      torso(c, 0.02),
      torso(second, 0.034, 0.97, 1.1),
      torso(c, 0.038, 1.02, 1.05),
      torso(second, 0.034, 1.82, 1.9),
      box('torso', -0.012, 0.012, 1.1, 1.82, 0.31, 0.328, shade(c, 0.62)),
      ...[1.2, 1.38, 1.56, 1.74].map((y) => box('torso', 0.03, 0.08, y - 0.025, y + 0.025, 0.31, 0.334, second)),
      ...mirrored((s) => [onBone('torso', chunk(0.05, 0.2, 0.02, shade(c, 0.62), [s * 0.27, 1.24, 0.325], 1, s * 0.35))]),
      ...sleeves(second, HAND, 1.91, 0.02),
      ...sleeves(c, HAND, 1.06, 0.034),
      ...sleeves(second, 1.0, 1.025, 0.038),
    ],
  },
  puffer: {
    sleeve: HAND,
    thick: 0.075,
    opens: true,
    draw: (c, second) => [
      torso(shade(c, 0.66), 0.04, 0.98),
      ...[0, 1, 2, 3].map((i) => torso(i % 2 ? shade(c, 0.93) : c, 0.075, 0.97 + i * 0.22, 1.165 + i * 0.22)),
      torso(second, 0.09, 1.84, 1.9),
      box('torso', -0.025, 0.025, 0.97, 1.9, 0.36, 0.392, second),
      ...sleeves(shade(c, 0.66), HAND, 1.9, 0.02),
      ...sleeves(second, HAND, 1.04, 0.035),
      ...[0, 1, 2].flatMap((i) => sleeves(i % 2 ? c : shade(c, 0.93), 1.07 + i * 0.285, 1.33 + i * 0.285, 0.05)),
    ],
  },
  vest: {
    sleeve: 1.4,
    thick: 0.045,
    opens: true,
    draw: (c, second) => [
      torso(second, 0),
      box('torso', -0.1, 0.1, 1.84, 1.9, 0.3, 0.32, shade(second, 0.78)),
      ...sleeves(second, 1.4, 1.9, 0),
      ...sleeves(shade(second, 0.82), 1.4, 1.48, 0.015),
      ...mirrored((s) => [
        block('torso', s > 0 ? 0.12 : -0.44, s > 0 ? 0.44 : -0.12, 0.97, 1.9, -0.345, 0.345, c, 0.04),
        box('torso', s * 0.275 - 0.105, s * 0.275 + 0.105, 1.06, 1.26, 0.345, 0.375, shade(c, 0.82)),
        box('torso', s * 0.275 - 0.115, s * 0.275 + 0.115, 1.23, 1.3, 0.345, 0.388, shade(c, 0.66)),
        box('torso', s * 0.275 - 0.02, s * 0.275 + 0.02, 1.215, 1.255, 0.38, 0.398, GOLD),
      ]),
      box('torso', -0.16, 0.16, 0.97, 1.9, -0.345, -0.3, c),
      box('torso', -0.38, 0.38, 1.03, 1.08, -0.352, -0.34, shade(c, 0.66)),
    ],
  },
  stormcoat: {
    sleeve: HAND,
    thick: 0.05,
    opens: true,
    skirted: true,
    draw: (c, second) => {
      const dark = shade(c, 0.84);
      return [
        torso(c, 0.05),
        box('torso', -0.15, 0.15, 1.76, 1.9, 0.33, 0.37, second),
        box('torso', -0.15, 0.15, 1.82, 1.86, 0.36, 0.378, accent(second)),
        box('torso', -0.04, 0.04, 1.0, 1.78, 0.34, 0.365, dark),
        ...[1.66, 1.44, 1.22].map((y) => box('torso', -0.1, 0.1, y - 0.03, y + 0.03, 0.35, 0.41, 0x8a5636)),
        block('torso', -0.34, 0.34, 1.64, 1.98, -0.47, -0.3, dark, 0.08),
        ...sleeves(c, HAND, 1.92, 0.03),
        ...sleeves(dark, HAND, 1.06, 0.045),
        block('root', -0.45, 0.45, 0.93, 1.04, -0.35, 0.35, c, 0.08),
        ...mirrored((s) => [
          drape(s, [[1.0, 0.44, 0.34], [0.56, 0.56, 0.49]], c, shade(c, 0.6)),
          drape(s, [[0.61, 0.562, 0.49], [0.52, 0.58, 0.51]], dark, shade(c, 0.6), undefined, 0.01),
          onBone(s > 0 ? 'leg-left' : 'leg-right', chunk(0.24, 0.08, 0.05, dark, [s * 0.3, 0.88, 0.395])),
        ]),
      ];
    },
  },
  flyer: {
    sleeve: HAND,
    thick: 0.03,
    opens: true,
    draw: (c, second) => {
      const dark = shade(c, 0.72);
      return [
        torso(c, 0.03, 1.06),
        torso(dark, 0.02, 0.97, 1.1),
        // Fur at the neck and the cuffs.
        block('torso', -0.46, 0.46, 1.77, 1.95, -0.38, 0.38, second, 0.12),
        box('torso', -0.1, 0.1, 1.1, 1.78, 0.32, 0.342, second),
        box('torso', -0.018, 0.018, 1.1, 1.78, 0.33, 0.356, GOLD),
        ...mirrored((s) => [box('torso', s * 0.27 - 0.08, s * 0.27 + 0.08, 1.2, 1.34, 0.32, 0.35, dark)]),
        ...sleeves(c, HAND, 1.91, 0.03),
        ...sleeves(second, HAND, 1.07, 0.05),
        { kind: 'quad', bone: 'arm-left', centre: [0.6, 1.64, 0.137], width: 0.26, height: 0.26, tile: 'star', colour: GOLD },
      ];
    },
  },
  tunic: {
    sleeve: HAND,
    thick: 0.02,
    skirted: true,
    draw: (c, second) => [
      torso(c, 0.02),
      box('torso', -0.19, 0.19, 1.83, 1.9, 0.31, 0.34, second),
      box('torso', -0.045, 0.045, 1.64, 1.84, 0.31, 0.335, second),
      box('torso', -0.018, 0.018, 1.7, 1.74, 0.33, 0.345, GOLD),
      ...sleeves(c, HAND, 1.9, 0.012),
      ...sleeves(second, HAND, 1.07, 0.026),
      block('root', -0.43, 0.43, 0.93, 1.04, -0.335, 0.335, c, 0.08),
      ...mirrored((s) => [
        drape(s, [[1.0, 0.4, 0.26], [0.56, 0.54, 0.46]], c, shade(c, 0.6)),
        drape(s, [[0.6, 0.542, 0.46], [0.48, 0.565, 0.485]], second, shade(c, 0.6), undefined, 0.01),
        ...HEM.map((x) => onBone(s > 0 ? 'leg-left' : 'leg-right', chunk(0.13, 0.09, 0.012, accent(second), [s * x, 0.535, 0.483], 0.05))),
      ]),
    ],
  },
};

const GOLD = 0xf6c445;
/** Where the points along a tunic's hem stand. */
const HEM: readonly P3[0][] = [0.09, 0.25, 0.41];

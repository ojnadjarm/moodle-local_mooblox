import type { BufferGeometry } from 'three';
import { TorusGeometry } from 'three';
import { facet } from '../world/landmarks/shapes';
import { block, join, limb, loft, plate, type Paint } from './loft';

/** Rough animals: cut-corner bodies with a clear outline and one job each. All face +z and stand on y 0. */
const INK = 0x2b2f3a;
const WHITE = 0xffffff;
const ROSE = 0xff8a9a;
const CREAM = 0xfff0d2;
const RED = 0xe2473a;

/** The kid avatars' square eyes on a front at `z`. */
function eyes(x: number, y: number, s: number, z: number): BufferGeometry[] {
  return [-1, 1].flatMap((k) => [block(s, s * 1.25, 0.03, INK, k * x, y, z), block(s * 0.4, s * 0.4, 0.02, WHITE, k * x + s * 0.18, y + s * 0.28, z + 0.02)]);
}
/** The same eyes on both flanks. */
function flankEyes(x: number, y: number, z: number, s: number): BufferGeometry[] {
  return [-1, 1].flatMap((k) => [block(0.03 * s * 10, s * 1.2, s, INK, k * x, y, z), block(0.033 * s * 10, s * 0.42, s * 0.42, WHITE, k * (x + 0.004 * s * 10), y + s * 0.26, z + s * 0.2)]);
}
const legs = (x: number, z0: number, z1: number, h: number, w: number, c: number, paw: number): BufferGeometry[] =>
  [-x, x].flatMap((a) => [z0, z1].flatMap((z) => [block(w, h, w * 1.1, c, a, h / 2 + 0.06, z, 0.8), block(w * 1.15, 0.12, w * 1.5, paw, a, 0.06, z + w * 0.18, 1.05)]));

/** The harbour dog: meets the boat, a life ring round its neck. */
export function dog(): BufferGeometry {
  const fur = 0xc98a4e;
  const dark = 0x7d4f2c;
  const coat: Paint = (p, n) => (n.y > 0.5 && p.z < 0.2 ? dark : n.y < -0.5 || (n.z > 0.5 && p.y < 0.75) ? CREAM : fur);
  return join([
    loft([{ z: -0.55, y: 0.62, w: 0.17, h: 0.16 }, { z: -0.42, y: 0.62, w: 0.25, h: 0.23 }, { z: 0.02, y: 0.6, w: 0.24, h: 0.21 }, { z: 0.36, y: 0.66, w: 0.29, h: 0.29 }, { z: 0.52, y: 0.7, w: 0.2, h: 0.2 }], coat),
    loft([{ z: 0.32, y: 1.12, w: 0.24, h: 0.22 }, { z: 0.42, y: 1.14, w: 0.32, h: 0.3 }, { z: 0.72, y: 1.12, w: 0.31, h: 0.28 }, { z: 0.8, y: 1.1, w: 0.24, h: 0.22 }], (p, n) => (n.z > 0.4 && p.x > 0.02 && p.y > 1.05 ? dark : fur)),
    loft([{ z: 0.76, y: 1.02, w: 0.18, h: 0.14 }, { z: 1.0, y: 1.0, w: 0.15, h: 0.11 }], CREAM),
    block(0.13, 0.09, 0.08, INK, 0, 1.09, 1.02), block(0.1, 0.03, 0.16, ROSE, 0, 0.9, 0.97),
    ...[-1, 1].map((s) => loft([{ x: s * 0.36, z: 0.42, y: 1.08, w: 0.05, h: 0.24 }, { x: s * 0.37, z: 0.66, y: 1.04, w: 0.05, h: 0.27 }], dark)),
    ...eyes(0.15, 1.2, 0.09, 0.82),
    ...ring(0.36, 0.11, 0, 0.84, 0.42, 0.35),
    ...legs(0.17, -0.38, 0.32, 0.42, 0.15, fur, CREAM),
    limb([[0, 0.72, -0.5, 0.08], [0, 0.95, -0.7, 0.09], [0, 1.2, -0.68, 0.08], [0, 1.3, -0.54, 0.03]], (p) => (p.y > 1.14 ? CREAM : fur), 5),
  ]);
}
/** A red and white life ring. */
export function ring(r: number, t: number, x: number, y: number, z: number, tilt: number): BufferGeometry[] {
  return Array.from({ length: 8 }, (_, k) => facet(new TorusGeometry(r, t, 5, 2, Math.PI / 4).rotateZ((k * Math.PI) / 4).rotateX(-tilt), k % 2 ? WHITE : RED, x, y, z));
}

/** The harbour cat: a slim tabby, tail up like a question mark. */
export function cat(): BufferGeometry {
  const fur = 0xf2a33a;
  const dark = 0xc96f1f;
  return join([
    loft([{ z: -0.42, y: 0.48, w: 0.15, h: 0.15 }, { z: -0.28, y: 0.48, w: 0.19, h: 0.18 }, { z: -0.12, y: 0.47, w: 0.18, h: 0.17 }, { z: 0.02, y: 0.47, w: 0.18, h: 0.17 }, { z: 0.16, y: 0.49, w: 0.19, h: 0.18 }, { z: 0.34, y: 0.52, w: 0.14, h: 0.15 }],
      (p, n) => (n.y < -0.5 || n.z > 0.6 ? CREAM : (p.z > -0.28 && p.z < -0.12) || (p.z > 0.02 && p.z < 0.16) ? dark : fur)),
    loft([{ z: 0.2, y: 0.84, w: 0.18, h: 0.15 }, { z: 0.28, y: 0.85, w: 0.26, h: 0.22 }, { z: 0.5, y: 0.84, w: 0.25, h: 0.21 }, { z: 0.58, y: 0.82, w: 0.18, h: 0.15 }], (p, n) => (n.y > 0.6 && Math.abs(p.x) < 0.14 ? dark : fur)),
    loft([{ z: 0.56, y: 0.76, w: 0.12, h: 0.07 }, { z: 0.65, y: 0.76, w: 0.08, h: 0.05 }], CREAM), block(0.06, 0.04, 0.04, ROSE, 0, 0.81, 0.65),
    ...[-1, 1].flatMap((s) => [plate([[s * 0.05, 1.02, 0.38], [s * 0.25, 1.0, 0.36], [s * 0.21, 1.3, 0.34]], 0.07, dark), plate([[s * 0.1, 1.04, 0.42], [s * 0.21, 1.03, 0.41], [s * 0.19, 1.2, 0.39]], 0.03, ROSE)]),
    ...eyes(0.12, 0.89, 0.08, 0.59),
    ...legs(0.11, -0.28, 0.2, 0.34, 0.1, fur, CREAM),
    limb([[0, 0.54, -0.38, 0.055], [0, 0.72, -0.6, 0.06], [0, 0.98, -0.62, 0.06], [0, 1.2, -0.5, 0.06], [0, 1.24, -0.34, 0.04]], (p) => (p.y > 1.16 ? CREAM : p.y > 0.84 && p.y < 1.08 ? dark : fur), 5),
  ]);
}

/** The stream's duck: a proper drake; its ducklings are the same, small. */
export function duck(): BufferGeometry {
  const green = 0x2f8f4e;
  return join([
    loft([{ z: -0.5, y: 0.34, w: 0.05, h: 0.04 }, { z: -0.36, y: 0.22, w: 0.2, h: 0.14 }, { z: -0.05, y: 0.17, w: 0.28, h: 0.2 }, { z: 0.22, y: 0.18, w: 0.24, h: 0.19 }, { z: 0.36, y: 0.24, w: 0.12, h: 0.12 }], (p) => (p.z < -0.36 ? INK : p.z > 0.12 ? 0x8a5636 : 0xf4f1ea)),
    limb([[0, 0.28, 0.24, 0.12], [0, 0.42, 0.27, 0.1], [0, 0.47, 0.27, 0.105]], (p) => (p.y > 0.42 ? WHITE : 0x8a5636), 6),
    loft([{ z: 0.12, y: 0.6, w: 0.1, h: 0.1 }, { z: 0.2, y: 0.61, w: 0.155, h: 0.15 }, { z: 0.36, y: 0.6, w: 0.14, h: 0.13 }, { z: 0.42, y: 0.58, w: 0.09, h: 0.08 }], green),
    loft([{ z: 0.4, y: 0.56, w: 0.08, h: 0.035 }, { z: 0.6, y: 0.55, w: 0.1, h: 0.02 }], 0xf2a33a),
    ...flankEyes(0.145, 0.65, 0.3, 0.06),
    ...[-1, 1].map((s) => loft([{ x: s * 0.24, z: -0.4, y: 0.32, w: 0.03, h: 0.02 }, { x: s * 0.28, z: -0.12, y: 0.26, w: 0.045, h: 0.11 }, { x: s * 0.26, z: 0.14, y: 0.24, w: 0.03, h: 0.07 }], (p) => (p.z < -0.24 ? 0x3f6fd9 : 0xb9b4ae))),
  ]);
}

/** A gull's body, nose to +z, its middle at y 0. */
export function gullBody(): BufferGeometry {
  return join([
    loft([{ z: -0.52, y: 0.05, w: 0.13, h: 0.015 }, { z: -0.3, y: 0.03, w: 0.07, h: 0.06 }, { z: 0, y: 0, w: 0.14, h: 0.13 }, { z: 0.2, y: 0.03, w: 0.11, h: 0.12 }, { z: 0.4, y: 0.1, w: 0.09, h: 0.09 }, { z: 0.48, y: 0.1, w: 0.05, h: 0.05 }], (p, n) => (n.y > 0.5 && p.z < 0.1 ? 0xb8c3cf : WHITE)),
    loft([{ z: 0.46, y: 0.09, w: 0.035, h: 0.03 }, { z: 0.62, y: 0.06, w: 0.015, h: 0.02 }], 0xf6b32e),
    ...flankEyes(0.085, 0.13, 0.4, 0.04),
  ]);
}
/** One long bent wing with a black tip, from the shoulder out to side `s`. */
export function gullWing(s: 1 | -1): BufferGeometry {
  return join([
    plate([[0, 0, 0.16], [s * 0.45, 0.1, 0.2], [s * 0.45, 0.1, -0.06], [0, 0, -0.14]], 0.04, 0xe6ecf2),
    plate([[s * 0.45, 0.1, 0.2], [s * 0.85, 0.06, 0.06], [s * 0.8, 0.06, -0.08], [s * 0.45, 0.1, -0.06]], 0.035, 0xb8c3cf),
    plate([[s * 0.85, 0.06, 0.06], [s * 1.12, 0, -0.14], [s * 0.8, 0.06, -0.08]], 0.03, INK),
  ]);
}
/** A gull at rest on a post. */
export function gullPerched(): BufferGeometry {
  return join([
    gullBody().rotateX(-0.25).translate(0, 0.3, 0),
    ...[-1, 1].flatMap((s) => [plate([[s * 0.13, 0.4, 0.2], [s * 0.15, 0.22, 0.05], [s * 0.05, 0.22, -0.62], [s * 0.1, 0.36, -0.1]], 0.05, (p) => (p.z < -0.2 ? INK : 0xb8c3cf)), block(0.035, 0.2, 0.035, 0xf6b32e, s * 0.06, 0.1, 0), block(0.08, 0.02, 0.12, 0xf6b32e, s * 0.06, 0.01, 0.03)]),
  ]);
}

/** Dolphin about 2.6 m long, bent as it leaps. */
export function dolphin(): BufferGeometry {
  const back = 0x4f8fd0;
  const belly = 0xeaf4fd;
  const two: Paint = (_, n) => (n.y < -0.15 ? belly : back);
  const bend = (z: number): number => 0.32 - 0.16 * z * z;
  return join([
    loft([[-1.35, 0.05, 0.08], [-1.05, 0.1, 0.13], [-0.6, 0.21, 0.24], [-0.05, 0.3, 0.33], [0.45, 0.29, 0.32], [0.8, 0.22, 0.25], [0.98, 0.12, 0.15]].map(([z, w, h]) => ({ z: z!, y: bend(z!), w: w!, h: h! })), two),
    loft([{ z: 0.92, y: 0.13, w: 0.1, h: 0.08 }, { z: 1.32, y: 0.03, w: 0.05, h: 0.04 }], two),
    plate([[0, 0.6, 0.18], [0, 0.98, -0.32], [0, 0.56, -0.24]], 0.07, 0x3d76b4),
    ...[-1, 1].flatMap((s) => [
      plate([[s * 0.22, 0.12, 0.52], [s * 0.62, -0.18, 0.12], [s * 0.24, 0.08, 0.22]], 0.06, 0x3d76b4),
      plate([[0, bend(-1.3), -1.2], [s * 0.5, bend(-1.3) + 0.04, -1.66], [0, bend(-1.3), -1.48]], 0.07, 0x3d76b4),
    ]),
    ...flankEyes(0.21, 0.27, 0.78, 0.08),
  ]);
}

/** Whale about 9 m long: a great blunt head, pleated throat, flukes high. */
export function whale(): BufferGeometry {
  const navy = 0x3f6cb0;
  const pleat: Paint = (p, n) => (n.y < 0.12 && p.y < 1.0 && p.z > -1.5 ? (Math.floor((p.z + 20) / 1.1) % 2 ? CREAM : 0xe2d3b4) : n.y > 0.8 ? 0x4d7cc2 : navy);
  return join([
    loft([[-5.6, 2.0, 0.2, 0.16], [-4.4, 1.35, 0.45, 0.4], [-2.9, 1.1, 0.95, 0.85], [-1.2, 1.05, 1.45, 1.2], [0.2, 1.05, 1.7, 1.38], [1.6, 1.05, 1.75, 1.42], [3.0, 1.1, 1.6, 1.32], [4.2, 1.15, 1.2, 1.05], [4.7, 1.15, 0.7, 0.65]].map(([z, y, w, h]) => ({ z: z!, y: y!, w: w!, h: h!, c: 0.5 })), pleat),
    ...[-1, 1].flatMap((s) => [
      plate([[0, 2.0, -5.3], [s * 1.9, 2.5, -6.5], [s * 1.2, 2.3, -6.3], [0, 2.05, -5.9]], 0.22, navy),
      plate([[s * 1.5, 0.5, 2.2], [s * 3.3, -0.1, 0.8], [s * 3.0, -0.1, 0.4], [s * 1.5, 0.4, 1.2]], 0.2, navy),
    ]),
    plate([[0, 2.3, -1.7], [0, 2.9, -2.7], [0, 1.95, -2.7]], 0.25, navy),
    block(0.5, 0.12, 0.35, INK, 0, 2.5, 2.4), ...flankEyes(1.5, 1.2, 3.35, 0.3),
  ]);
}

/** Sea turtle about 1.5 m: a plated dome and long flippers. */
export function turtle(): BufferGeometry {
  const skin = 0x9ed27a;
  const a = 0x2f7a40;
  const b = 0x86cf62;
  return join([
    loft([{ z: -0.62, y: 0.2, w: 0.2, h: 0.08 }, { z: -0.4, y: 0.3, w: 0.44, h: 0.2 }, { z: -0.05, y: 0.36, w: 0.56, h: 0.28, c: 0.55 }, { z: 0.3, y: 0.32, w: 0.48, h: 0.22 }, { z: 0.54, y: 0.24, w: 0.26, h: 0.1 }],
      (p, n) => (n.y < 0.1 ? 0xe8d7a0 : (Math.floor((p.z + 5.05) / 0.34) + (Math.abs(p.x) > 0.24 ? 1 : 0)) % 2 ? a : b)),
    loft([{ z: 0.5, y: 0.3, w: 0.1, h: 0.09 }, { z: 0.66, y: 0.35, w: 0.17, h: 0.15 }, { z: 0.86, y: 0.34, w: 0.13, h: 0.11 }], skin),
    ...flankEyes(0.165, 0.39, 0.74, 0.07),
    ...[-1, 1].flatMap((s) => [plate([[s * 0.36, 0.16, 0.42], [s * 1.02, 0.08, 0.12], [s * 1.06, 0.06, -0.12], [s * 0.4, 0.14, 0.1]], 0.08, skin), plate([[s * 0.28, 0.14, -0.4], [s * 0.6, 0.06, -0.72], [s * 0.42, 0.06, -0.78], [s * 0.14, 0.14, -0.52]], 0.07, skin)]),
  ]);
}

/** Beach crab with one great claw, up and waving. */
export function crab(): BufferGeometry {
  const shell = 0xf0563c;
  const claw = (s: number, k: number): BufferGeometry[] => [
    limb([[s * 0.3, 0.26, 0.16, 0.05], [s * 0.52, 0.34, 0.3, 0.06], [s * 0.54, 0.34 + 0.2 * k, 0.32, 0.07]], shell, 5),
    ...[-1, 1].map((q) => limb([[s * 0.54, 0.34 + 0.18 * k, 0.32, 0.09 * k], [s * 0.54 + q * 0.1 * k, 0.4 + 0.3 * k, 0.32, 0.07 * k], [s * 0.54 + q * 0.03 * k, 0.4 + 0.5 * k, 0.32, 0.012]], 0xff7a52, 5)),
  ];
  return join([
    loft([{ z: -0.22, y: 0.24, w: 0.24, h: 0.08 }, { z: 0, y: 0.27, w: 0.4, h: 0.14 }, { z: 0.2, y: 0.25, w: 0.3, h: 0.09 }], (_, n) => (n.y < -0.2 ? CREAM : shell)),
    ...claw(1, 1.25), ...claw(-1, 0.7),
    ...[-1, 1].flatMap((s) => [block(0.03, 0.14, 0.03, shell, s * 0.1, 0.42, 0.14), block(0.09, 0.1, 0.09, INK, s * 0.1, 0.52, 0.14), ...[-0.16, 0, 0.14].map((z) => limb([[s * 0.32, 0.24, z, 0.035], [s * 0.56, 0.26, z * 1.4, 0.03], [s * 0.66, 0, z * 1.7, 0.015]], shell, 4))]),
  ]);
}

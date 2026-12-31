import type { BufferGeometry } from 'three';
import { block, join, limb, loft, plate, type Paint } from '../world/loft';

/** Rough: the beast's own small folk, all facing +z on y 0. */
const FUR = 0xe8712f;
const PALE = 0xfff0d2;
const INK = 0x33283a;

export type Pose = 'run' | 'leap' | 'sit' | 'curl';

function head(x: number, y: number, z: number, asleep = false, up = 0): BufferGeometry[] {
  const g = [
    loft([{ z: -0.2, y: 0, w: 0.2, h: 0.17 }, { z: -0.08, y: 0.02, w: 0.3, h: 0.25 }, { z: 0.2, y: 0, w: 0.26, h: 0.2 }, { z: 0.27, y: -0.06, w: 0.12, h: 0.1 }, { z: 0.5, y: -0.1, w: 0.06, h: 0.05 }], (p, n) => ((p.y < -0.05 && n.y < 0.5) || (Math.abs(p.x) > 0.16 && p.z > 0.05 && p.y < 0) ? PALE : FUR)),
    block(0.1, 0.07, 0.07, INK, 0, -0.07, 0.5),
    ...[-1, 1].flatMap((s) => [
      plate([[s * 0.06, 0.2, -0.02], [s * 0.3, 0.14, -0.04], [s * 0.25, 0.56, -0.08]], 0.09, FUR),
      plate([[s * 0.22, 0.4, -0.05], [s * 0.28, 0.38, -0.05], [s * 0.255, 0.58, -0.08]], 0.11, INK),
      block(0.08, asleep ? 0.025 : 0.11, 0.03, INK, s * 0.14, 0.06, 0.235),
    ]),
  ];
  for (const p of g) p.rotateX(-up).translate(x, y, z);
  return g;
}
const brush = (path: readonly (readonly [number, number, number, number])[]): BufferGeometry => limb(path, (p) => (Math.hypot(p.x - path.at(-1)![0], p.y - path.at(-1)![1], p.z - path.at(-1)![2]) < 0.24 ? PALE : FUR), 6);
const leg = (x: number, y: number, z: number, dz: number, dy = -0.42): BufferGeometry => limb([[x, y, z, 0.085], [x, y + dy * 0.55, z + dz * 0.45, 0.06], [x, y + dy, z + dz, 0.05]], (p) => (p.y < y + dy * 0.45 ? INK : FUR), 5);

export function cub(pose: Pose): BufferGeometry {
  const coat: Paint = (_, n) => (n.y < -0.4 ? PALE : FUR);
  if (pose === 'curl') {
    return join([
      loft([{ z: -0.5, y: 0.2, w: 0.2, h: 0.16 }, { z: -0.3, y: 0.27, w: 0.4, h: 0.26 }, { z: 0.1, y: 0.27, w: 0.42, h: 0.27 }, { z: 0.38, y: 0.2, w: 0.24, h: 0.18 }], coat),
      ...head(0.22, 0.26, 0.4, true), brush([[-0.1, 0.2, -0.5, 0.1], [0.42, 0.18, -0.42, 0.17], [0.62, 0.18, 0, 0.18], [0.5, 0.16, 0.42, 0.13], [0.3, 0.14, 0.62, 0.03]]),
    ]);
  }
  if (pose === 'sit') {
    return join([
      loft([{ z: -0.34, y: 0.24, w: 0.26, h: 0.24 }, { z: -0.12, y: 0.4, w: 0.29, h: 0.38 }, { z: 0.12, y: 0.56, w: 0.21, h: 0.3 }, { z: 0.2, y: 0.6, w: 0.12, h: 0.2 }], (_, n) => (n.z > 0.35 ? PALE : FUR)),
      ...head(0, 0.98, 0.14, false, 0.35), leg(-0.12, 0.44, 0.14, 0.06), leg(0.12, 0.44, 0.14, 0.06),
      brush([[0.05, 0.12, -0.4, 0.09], [0.4, 0.14, -0.5, 0.15], [0.62, 0.2, -0.26, 0.15], [0.66, 0.3, 0.02, 0.03]]),
    ]);
  }
  const up = pose === 'leap';
  const parts = [
    loft([{ z: -0.5, y: 0.52, w: 0.14, h: 0.13 }, { z: -0.34, y: 0.54, w: 0.21, h: 0.2 }, { z: 0.02, y: 0.56, w: 0.2, h: 0.18 }, { z: 0.32, y: 0.58, w: 0.23, h: 0.22 }, { z: 0.46, y: 0.62, w: 0.14, h: 0.15 }], coat),
    ...head(0, 0.8, 0.58), leg(-0.13, 0.46, 0.34, up ? 0.42 : 0.5, up ? -0.24 : -0.3), leg(0.13, 0.46, 0.34, up ? 0.36 : -0.12, up ? -0.3 : -0.42),
    leg(-0.13, 0.46, -0.36, up ? -0.46 : 0.3, up ? -0.26 : -0.42), leg(0.13, 0.46, -0.36, up ? -0.4 : -0.42, up ? -0.32 : -0.3),
    brush([[0, 0.56, -0.5, 0.08], [0, 0.62, -0.78, 0.16], [0, 0.72, -1.08, 0.18], [0, 0.86, -1.34, 0.1], [0, 0.94, -1.5, 0.02]]),
  ];
  const g = join(parts);
  return up ? g.rotateX(-0.42).translate(0, 0.75, 0) : g;
}

/** A hare flat out, ears back. */
export function hare(): BufferGeometry {
  const fur = 0xb99a7c;
  return join([
    loft([{ z: -0.4, y: 0.42, w: 0.14, h: 0.13 }, { z: -0.22, y: 0.45, w: 0.21, h: 0.2 }, { z: 0.12, y: 0.42, w: 0.17, h: 0.16 }, { z: 0.26, y: 0.44, w: 0.1, h: 0.1 }], (_, n) => (n.y < -0.4 ? PALE : fur)),
    loft([{ z: 0.24, y: 0.6, w: 0.12, h: 0.12 }, { z: 0.36, y: 0.6, w: 0.14, h: 0.13 }, { z: 0.54, y: 0.56, w: 0.07, h: 0.07 }], fur),
    ...[-1, 1].flatMap((s) => [plate([[s * 0.03, 0.7, 0.34], [s * 0.12, 0.7, 0.32], [s * 0.15, 0.98, -0.02], [s * 0.07, 0.96, -0.04]], 0.05, fur), block(0.03, 0.06, 0.06, INK, s * 0.135, 0.63, 0.42)]),
    block(0.16, 0.16, 0.14, 0xffffff, 0, 0.52, -0.44),
    ...[-1, 1].flatMap((s) => [limb([[s * 0.12, 0.4, -0.26, 0.1], [s * 0.13, 0.26, -0.5, 0.05], [s * 0.13, 0.2, -0.78, 0.035]], fur, 5), limb([[s * 0.09, 0.36, 0.2, 0.06], [s * 0.09, 0.2, 0.42, 0.04], [s * 0.09, 0.14, 0.58, 0.03]], fur, 5)]),
  ]);
}

/** A heron taking off, wings up, legs trailing. */
export function heron(): BufferGeometry {
  const blue = 0xdbe6f6;
  const dark = 0x9db0d6;
  return join([
    loft([{ z: -0.6, y: 0.0, w: 0.05, h: 0.03 }, { z: -0.3, y: 0.06, w: 0.13, h: 0.12 }, { z: 0.1, y: 0.16, w: 0.16, h: 0.16 }, { z: 0.36, y: 0.28, w: 0.08, h: 0.09 }], (_, n) => (n.y < -0.2 ? 0xf6f3ec : blue)),
    limb([[0, 0.28, 0.32, 0.07], [0, 0.56, 0.54, 0.05], [0, 0.78, 0.46, 0.045], [0, 0.98, 0.58, 0.05]], 0xf6f3ec, 5),
    loft([{ z: 0.52, y: 1.0, w: 0.06, h: 0.06 }, { z: 0.68, y: 1.0, w: 0.07, h: 0.06 }, { z: 0.76, y: 0.99, w: 0.03, h: 0.03 }, { z: 1.16, y: 0.95, w: 0.01, h: 0.01 }], (p) => (p.z > 0.74 ? 0xf2b14a : 0xf6f3ec)),
    plate([[0, 1.05, 0.62], [0, 1.1, 0.36], [0, 1.02, 0.56]], 0.04, dark),
    ...[-1, 1].flatMap((s) => [
      plate([[s * 0.12, 0.22, 0.26], [s * 0.75, 0.78, 0.34], [s * 0.72, 0.62, -0.26], [s * 0.12, 0.16, -0.3]], 0.05, blue),
      plate([[s * 0.75, 0.78, 0.34], [s * 1.5, 1.2, 0.06], [s * 1.35, 0.96, -0.3], [s * 0.72, 0.62, -0.26]], 0.045, dark),
      limb([[s * 0.06, 0.02, -0.24, 0.03], [s * 0.06, -0.2, -0.7, 0.022], [s * 0.07, -0.3, -1.1, 0.02]], 0x8a6a4a, 4),
    ]),
  ]);
}

/** A kite in the shape of the beast's face, its tail of bows trailing behind the wind. */
export function kite(): BufferGeometry {
  const bow = (x: number, y: number, c: number): BufferGeometry[] => [plate([[x, y, 0], [x - 0.22, y + 0.12, 0], [x - 0.2, y - 0.14, 0]], 0.03, c), plate([[x, y, 0], [x + 0.22, y + 0.14, 0], [x + 0.2, y - 0.12, 0]], 0.03, c)];
  return join([
    plate([[0, -0.95, 0], [0.95, 0.15, 0], [0.8, 1.2, 0], [0.3, 0.62, 0], [-0.3, 0.62, 0], [-0.8, 1.2, 0], [-0.95, 0.15, 0]], 0.06, 0xe5484d),
    plate([[0, -0.75, 0.04], [0.55, -0.12, 0.04], [0, 0.1, 0.04], [-0.55, -0.12, 0.04]], 0.06, 0xfff3dc),
    ...[-1, 1].map((s) => plate([[s * 0.2, 0.22, 0.05], [s * 0.6, 0.42, 0.05], [s * 0.5, 0.18, 0.05]], 0.06, INK)),
    limb([[0, -0.95, 0, 0.025], [0.25, -1.5, 0, 0.02], [-0.1, -2.1, 0, 0.02], [0.3, -2.7, 0, 0.02], [0.05, -3.2, 0, 0.01]], 0xfff3dc, 4),
    ...bow(0.22, -1.45, 0xf6c445), ...bow(-0.08, -2.05, 0x2fa39a), ...bow(0.28, -2.65, 0xf6c445),
  ]);
}

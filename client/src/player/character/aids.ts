import { Vector3, type BufferGeometry } from 'three';
import { limb, skin } from '../../world/loft';
import { block, box, mirrored, type Part } from './parts';
import { ball, chunk, mesh, strand } from './shapes';

const CARBON = 0x2b2f3a;
const STEEL = 0xc9cfda;

/** Hearing aids behind both ears, or cochlear implants with their coil on the head; `out` is how far cloth stands off the head there. */
export function hearingParts(kind: string, colour: number, out = 0): Part[] {
  if (kind === 'none') return [];
  return mirrored((s) => {
    const x = s * (0.445 + out);
    const parts: Part[] = [
      chunk(0.07, 0.2, 0.1, colour, [x, 2.2, 0.17], 0.6),
      strand([[x, 2.28, 0.16, 0.026], [x, 2.35, 0.21, 0.024], [x, 2.3, 0.28, 0.02], [x, 2.17, 0.3, 0.018]], STEEL),
      ball([x - s * 0.03, 2.14, 0.3], 0.05, colour, 0),
    ];
    if (kind === 'implant') {
      parts.push(
        strand([[x, 2.29, 0.16, 0.016], [x + s * 0.05, 2.42, 0.08, 0.016], [x + s * 0.06, 2.54, 0, 0.016]], CARBON),
        mesh(limb([[s * 0.4, 2.56, -0.04, 0.1], [x + s * 0.045, 2.56, -0.04, 0.1]], colour, 8)),
        mesh(limb([[x + s * 0.04, 2.56, -0.04, 0.045], [x + s * 0.055, 2.56, -0.04, 0.045]], STEEL, 6)),
      );
    }
    return parts;
  });
}

/** The blade's curve from the socket to the toe: height, z and half width (m). */
const CURVE = [[0.52, 0.02, 0.1], [0.4, -0.05, 0.1], [0.28, -0.13, 0.1], [0.17, -0.15, 0.1], [0.08, -0.1, 0.1], [0.045, 0.02, 0.1], [0.05, 0.28, 0.085]] as const;

/** A flat carbon spring along `CURVE`. */
function spring(x: number): BufferGeometry {
  return skin(CURVE.map(([y, z, w], i) => {
    const [a, b] = [CURVE[Math.max(0, i - 1)]!, CURVE[Math.min(CURVE.length - 1, i + 1)]!];
    const n = new Vector3(0, b[1] - a[1], a[0] - b[0]).setLength(0.028);
    return ([[w, 1], [-w, 1], [-w, -1], [w, -1]] as const).map(([dx, k]) => new Vector3(x + dx, y, z).addScaledVector(n, k));
  }), CARBON);
}

/** Where the socket of a running blade ends and the leg or trouser goes on (m). */
export const SOCKET_TOP = 0.6;

/** A running blade in place of a lower leg: socket, carbon spring, sole. */
export function bladeParts(side: 1 | -1, colour: number): Part[] {
  const bone = side > 0 ? 'leg-left' : 'leg-right';
  const x = side * 0.2;
  return [
    block(bone, x - 0.17, x + 0.17, 0.46, SOCKET_TOP, -0.17, 0.17, colour, 0.06),
    mesh(spring(x), undefined, bone),
    box(bone, x - 0.1, x + 0.1, 0, 0.03, -0.06, 0.28, colour),
  ];
}

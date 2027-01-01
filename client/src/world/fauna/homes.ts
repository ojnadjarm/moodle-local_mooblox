import type { BufferGeometry } from 'three';
import type { BeastKind } from '../beasts';
import { bakeAo } from '../landmarks/shapes';
import { join, limb, plate, type Paint } from '../loft';
import { PropColour } from '../props/prop-shapes';

const BARK = { hi: 0x9a7356, lo: 0x6f5140, cut: 0xe3c08c } as const;
const EARTH = { hi: 0x9fbf68, lo: 0x8a6a4c } as const;
const STONE = { hi: 0xb9b2b0, lo: 0x8c868c } as const;
const DARK = 0x33263a;
const MOSS = 0x7fa85a;

const bark: Paint = (p, n) => (n.y > 0.75 ? MOSS : Math.floor(Math.atan2(p.x, p.z) * 2.2 + 20) % 2 ? BARK.hi : BARK.lo);

/** The owls' two perches on their snag, in its own frame. */
export const PERCHES = [[0.74, 1.3, 0.34], [-0.72, 1.78, 0.26]] as const;

/** A home's pieces, its foot at the origin, open towards +z. */
function pieces(kind: BeastKind): BufferGeometry[] {
  switch (kind) {
    // A mound under a root, its way in dark and trodden.
    case 'fox':
      return [
        limb([[0, -0.25, 0, 1.3], [0, 0.35, -0.05, 1.15], [0, 0.78, -0.12, 0.72], [0, 0.95, -0.15, 0.2]], (_, n) => (n.y > 0.35 ? EARTH.hi : EARTH.lo), 9),
        limb([[0, 0.34, 0.6, 0.5], [0, 0.32, 1.14, 0.46]], DARK, 7),
        limb([[-0.72, -0.1, 1.12, 0.13], [-0.56, 0.62, 1.02, 0.16], [0.02, 0.94, 0.84, 0.17], [0.6, 0.6, 1.0, 0.15], [0.86, -0.1, 1.16, 0.1]], bark, 5),
      ];
    // A dead trunk with a hollow, broken off high, two boughs to sit on.
    case 'owl':
      return [
        limb([[0, -0.2, 0, 0.62], [0, 0.3, 0, 0.42], [0.04, 1.3, 0, 0.36], [-0.03, 2.2, 0.02, 0.33], [-0.05, 2.62, -0.06, 0.16]], bark, 8),
        plate([[-0.16, 0.86, 0.36], [0.2, 0.86, 0.36], [0.24, 1.2, 0.36], [0.02, 1.42, 0.35], [-0.18, 1.2, 0.36]], 0.06, DARK),
        ...PERCHES.map(([x, y, z]) => limb([[0, y - 0.34, 0, 0.17], [x * 0.7, y - 0.12, z * 0.7, 0.13], [x * 1.45, y - 0.08, z * 1.4, 0.07]], bark, 5)),
      ];
    // A fallen trunk, cut ends pale, one stub of a bough.
    case 'bear':
      return [
        limb([[-1.35, 0.34, 0.06, 0.4], [-0.3, 0.36, 0, 0.43], [1.3, 0.3, -0.08, 0.36]], (p, n) => (Math.abs(n.x) > 0.8 ? BARK.cut : n.y > 0.7 ? MOSS : p.y > 0.4 ? BARK.hi : BARK.lo), 8),
        limb([[0.5, 0.5, 0, 0.13], [0.72, 1.0, -0.1, 0.08]], bark, 5),
      ];
    // A ring of stones about a warm hearth.
    case 'dragon':
      return [
        ...Array.from({ length: 8 }, (_, i) => {
          const a = 0.62 + (i / 7) * (2 * Math.PI - 1.24);
          const k = 0.16 + 0.06 * ((i * 5) % 3);
          return limb([[0, -0.06, 0, 0.3], [0, k, 0, 0.27], [0, k + 0.08, 0, 0.14]], (_p, n) => (n.y > 0.4 ? STONE.hi : STONE.lo), 6).rotateY(a + i).translate(Math.sin(a) * 0.9, 0, Math.cos(a) * 0.9);
        }),
        limb([[0, -0.05, 0, 0.66], [0, 0.08, 0, 0.56], [0, 0.17, 0, 0.3], [0, 0.2, 0, 0.05]], (p) => (Math.hypot(p.x, p.z) < 0.4 ? PropColour.lamp : 0xe0643a), 7),
      ];
    case 'whale':
      return [];
  }
}

/** The home of a kind's den, or null where it has none. */
export function home(kind: BeastKind): BufferGeometry | null {
  const g = pieces(kind);
  if (!g.length) return null;
  // The hearth keeps its clean lamp colour: it glows at night.
  const warm = kind === 'dragon' ? [g.pop()!] : [];
  return join([bakeAo(join(g), 0, 0.9, 0.25), ...warm]);
}

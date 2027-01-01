import { limb } from '../../world/loft';
import { CLOTH } from './catalog';
import { accent, block, box, mirrored, shade, type BoneName, type Part, type QuadPart } from './parts';
import { mesh, onBone, sheet, type P3 } from './shapes';

const GOLD = 0xf6c445;
const CREAM = 0xfff8ee;
const WOOD = 0xb97a4a;
const WOOD_DARK = 0x8a5636;

/** A flat star or the child's drawing on something worn, seen from the front or from behind. */
const badge = (bone: BoneName, tile: string, [x, y, z]: P3, size: number, behind: boolean, colour = GOLD, lean = 0): QuadPart => ({ kind: 'quad', bone, centre: [x, y, z], width: tile === 'drawing' ? (size * 4) / 3 : size, height: size, tile, colour, behind, lean });

/** Straps over the front that hold what is on the back; `front` and `back` are the cloth's. */
export function straps(front: number, back: number, side: number, colour: number): Part[] {
  return mirrored((s) => [
    box('torso', s * 0.31 - 0.05, s * 0.31 + 0.05, 1.12, 1.9, front - 0.01, front + 0.03, colour),
    box('torso', s * 0.31 - 0.055, s * 0.31 + 0.055, 1.34, 1.39, front, front + 0.04, GOLD),
    box('torso', s > 0 ? 0.3 : -side, s > 0 ? side : -0.3, 1.1, 1.18, back, front + 0.025, colour),
  ]);
}

/** Heights of a cape's rows, and its half width and how far it stands off the back there. */
const CAPE = [[1.86, 0.6, 0.36], [1.14, 0.84, 0.52], [0.48, 1.0, 0.68], [0.36, 1.02, 0.7]] as const;

/** A cape in folds with a gold hem, and a mantle whose ends move with the arms: stars all over it, or the child's drawing large across it. */
function cape(c: number, thick: number, own: boolean): Part[] {
  const lining = accent(c);
  const front = 0.3 + thick;
  const rows = CAPE.map(([y, half, z]) => Array.from({ length: 9 }, (_, i): P3 => {
    const u = -1 + i / 4;
    // Behind a drawing the middle hangs flat.
    const fold = own && Math.abs(u) < 0.7 ? 0 : i % 2 ? -0.07 * (2 - y / 1.86) : 0;
    return [u * half, y, -z - thick + fold + 0.26 * (1 - y / 2.2) * u * u];
  }));
  const at = (y: number): number => 0.36 + (y > 1.14 ? ((1.86 - y) / 0.72) * 0.16 : 0.16 + ((1.14 - y) / 0.66) * 0.16) + thick + (own ? 0.012 : 0.09);
  const stars = ([[-0.5, 0.86, 0.26], [-0.16, 1.34, 0.2], [0.3, 0.8, 0.3], [0.48, 1.3, 0.18], [-0.06, 0.62, 0.16]] as const).map(([x, y, r]) => badge('cape', 'star', [x, y, -at(y)], r, true));
  return [
    sheet('cape', rows, (r, i) => (r === 2 ? GOLD : i % 2 && !own ? shade(c, 0.86) : c), (r) => (r === 2 ? GOLD : lining)),
    ...(own ? [badge('cape', 'drawing', [0, 1.02, -0.56 - thick], 1.02, true, 0xffffff, -0.24)] : stars),
    block('torso', -0.43, 0.43, 1.76, 1.95, -0.34 - thick, front + 0.045, c, 0.1),
    block('torso', -0.44, 0.44, 1.73, 1.77, -0.33 - thick, front + 0.055, GOLD, 0.1),
    badge('torso', 'star', [0, 1.74, front + 0.065], 0.28, false),
    ...mirrored((s) => {
      const bone = s > 0 ? 'arm-left' : 'arm-right';
      const [x0, x1] = s > 0 ? [0.4, 0.86] : [-0.86, -0.4];
      return [block(bone, x0, x1, 1.76, 1.95, -0.38, 0.18, c, 0.09), block(bone, x0, x1 + (s > 0 ? 0.01 : 0), 1.73, 1.77, -0.39, 0.19, GOLD, 0.09), badge(bone, 'star', [s * 0.64, 1.86, 0.186], 0.13, false, CREAM)];
    }),
  ];
}

/** A tall pack for a long way: bedroll, mug, and the child's own flag on a pole. */
function trekpack(c: number, front: number, back: number, side: number): Part[] {
  const dark = shade(c, 0.76);
  const roll = CLOTH['teal']!;
  return [
    block('torso', -0.38, 0.38, 1.14, 1.9, back - 0.38, back, c, 0.1),
    block('torso', -0.41, 0.41, 1.8, 1.98, back - 0.42, back - 0.02, dark, 0.1),
    block('torso', -0.26, 0.26, 1.24, 1.56, back - 0.48, back - 0.34, shade(c, 0.9), 0.07),
    box('torso', -0.27, 0.27, 1.49, 1.58, back - 0.5, back - 0.36, dark),
    box('torso', -0.04, 0.04, 1.44, 1.52, back - 0.52, back - 0.48, GOLD),
    onBone('torso', mesh(limb([[-0.56, 1.0, back - 0.22, 0.17], [0.56, 1.0, back - 0.22, 0.17]], roll, 7))),
    ...mirrored((s) => [onBone('torso', mesh(limb([[s * 0.26, 1.0, back - 0.22, 0.185], [s * 0.34, 1.0, back - 0.22, 0.185]], accent(roll), 7)))]),
    onBone('torso', mesh(limb([[-0.48, 1.3, back - 0.2, 0.1], [-0.48, 1.5, back - 0.2, 0.1]], CLOTH['grey']!, 6))),
    box('torso', 0.4, 0.45, 1.2, 3.42, back - 0.25, back - 0.2, WOOD_DARK),
    box('torso', 0.38, 0.47, 3.42, 3.5, back - 0.27, back - 0.18, GOLD),
    box('torso', 0.45, 1.27, 2.78, 3.38, back - 0.235, back - 0.215, CREAM),
    badge('torso', 'drawing', [0.86, 3.08, back - 0.209], 0.56, false, 0xffffff),
    badge('torso', 'drawing', [0.86, 3.08, back - 0.241], 0.56, true, 0xffffff),
    ...straps(front, back, side, dark),
  ];
}

/** Wings of wood and sailcloth, as on the boats: cream cloth between ribs, every other field in the chosen colour. */
function wings(c: number, front: number, back: number, side: number): Part[] {
  return [
    ...mirrored((s) => {
      const bone = s > 0 ? 'wing-left' : 'wing-right';
      const root: P3 = [s * 0.16, 1.66, -0.42];
      const wrist: P3 = [s * 0.68, 2.72, -0.56];
      const tips: P3[] = [[s * 0.96, 3.72, -0.6], [s * 1.54, 3.34, -0.65], [s * 1.66, 2.68, -0.65], [s * 1.24, 1.9, -0.58], [s * 0.26, 1.34, -0.44]];
      const between = (a: P3, b: P3, t: number, z = 0): P3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t + z];
      const rod = (...path: (readonly [number, number, number, number])[]): Part => onBone(bone, mesh(limb(path, WOOD, 3)));
      return [
        ...tips.slice(1).flatMap((b, k) => {
          const a = tips[k]!;
          const from = k === 3 ? root : wrist;
          const cloth = k % 2 ? c : CREAM;
          const [m1, m2] = [between(wrist, a, 0.55), between(from, b, 0.55)];
          return sheet(bone, [[wrist, between(wrist, from, 0.5), from], [m1, between(m1, m2, 0.5, -0.07), m2], [a, between(between(a, b, 0.5), wrist, 0.2), b]], () => cloth, () => shade(cloth, 0.9));
        }),
        ...tips.slice(0, 4).map((t) => rod([...wrist, 0.042], [...t, 0.026])),
        ...tips.slice(0, 3).map(([x, y, z]) => box(bone, x - 0.045, x + 0.045, y - 0.045, y + 0.045, z - 0.045, z + 0.045, GOLD)),
        onBone(bone, mesh(limb([[...root, 0.07], [s * 0.5, 2.12, -0.5, 0.06], [...wrist, 0.07]], WOOD_DARK, 5))),
        block(bone, wrist[0] - 0.09, wrist[0] + 0.09, 2.63, 2.81, -0.66, -0.46, GOLD, 0.04),
      ];
    }),
    block('torso', -0.26, 0.26, 1.36, 1.8, back - 0.1, back, WOOD_DARK, 0.06),
    ...straps(front, back, side, shade(WOOD_DARK, 0.8)),
  ];
}

/** An earned thing on the back over cloth that stands `thick` off the body, or null when `kind` is none of them. */
export function grandBack(kind: string, colour: number, thick: number): Part[] | null {
  const [front, back, side] = [0.3 + thick, -0.3 - thick, 0.42 + thick];
  if (kind === 'cape' || kind === 'drawcape') return cape(colour, thick, kind === 'drawcape');
  if (kind === 'trekpack') return trekpack(colour, front, back, side);
  if (kind === 'wings') return wings(colour, front, back, side);
  return null;
}

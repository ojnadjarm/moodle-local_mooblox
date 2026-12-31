import { Color, IcosahedronGeometry, Vector3, type BufferGeometry } from 'three';
import { block as slab, limb, loft, painted, skin, type Cut } from '../../world/loft';
import type { BoneName, BoxPart, HatTag, MeshPart, Part, SpikePart } from './parts';

export type P3 = readonly [number, number, number];

/** The half of space where x, y, z times the first three reach the fourth. */
export type Half = readonly [number, number, number, number];

/** Loft geometry as one part of the character. */
export function mesh(g: BufferGeometry, tag?: HatTag, bone: BoneName = 'head'): MeshPart {
  return { kind: 'mesh', bone, positions: g.getAttribute('position').array as Float32Array, colours: g.getAttribute('color').array as Float32Array, ...(tag && { tag }) };
}

/** A strand along `path` ([x, y, z, radius]), four-sided unless told. */
export const strand = (path: readonly (readonly [number, number, number, number])[], colour: number, tag?: HatTag, sides = 4): MeshPart => mesh(limb(path, colour, sides), tag);

/** A pointed lock from its root over `mid` to its tip. */
export const lock = (root: P3, mid: P3, tip: P3, r: number, colour: number, tag?: HatTag): MeshPart => strand([[...root, r], [...mid, r * 0.8], [...tip, r * 0.12]], colour, tag);

/** A block that narrows downwards to `taper` of its width, leaning `lean` radians in the plane of the face. */
export const chunk = (w: number, h: number, d: number, colour: number, [x, y, z]: P3, taper = 1, lean = 0, tag?: HatTag): MeshPart =>
  mesh(slab(w, h, d, colour, 0, 0, 0, taper).rotateZ(lean).translate(x, y, z), tag);

/** A body through cuts along z. */
export const body = (cuts: readonly Cut[], colour: number, tag?: HatTag, bone?: BoneName): MeshPart => mesh(loft(cuts, colour), tag, bone);

/** A faceted ball; `detail` 0 has 20 faces, 1 has 80. */
export function ball([x, y, z]: P3, r: number, colour: number, detail: 0 | 1 = 1, tag?: HatTag): MeshPart {
  const pos = Array.from(new IcosahedronGeometry(r, detail).translate(x, y, z).getAttribute('position').array);
  const { r: red, g, b } = new Color(colour);
  return mesh(painted(pos, pos.map((_, i) => [red, g, b][i % 3]!)), tag);
}

/** A box or spike as triangles. */
function triangles(p: BoxPart | SpikePart): MeshPart {
  const [x0, y0, z0] = p.min;
  const [x1, y1, z1] = p.max;
  const k = p.kind === 'box' ? (p.bevel ?? 0) : 0;
  const flat = k ? [[x1 - k, z1], [x1, z1 - k], [x1, z0 + k], [x1 - k, z0], [x0 + k, z0], [x0, z0 + k], [x0, z1 - k], [x0 + k, z1]] : [[x1, z1], [x1, z0], [x0, z0], [x0, z1]];
  const ring = (y: number) => flat.map(([x, z]) => new Vector3(x, y, z));
  const top = p.kind === 'box' ? ring(y1) : flat.map(() => new Vector3(...p.apex));
  return mesh(skin([ring(y0), top], p.colour), p.tag, p.bone);
}

/** What of `parts` lies in `half`, cut clean along its edge. */
export function within(parts: readonly Part[], half: Half): Part[] {
  const over = (p: ArrayLike<number>, i: number): number => p[i]! * half[0] + p[i + 1]! * half[1] + p[i + 2]! * half[2] - half[3];
  return parts.flatMap((part): Part[] => {
    if (part.kind === 'quad') return [part];
    const m = part.kind === 'mesh' ? part : triangles(part);
    const at = Array.from({ length: m.positions.length / 3 }, (_, i) => over(m.positions, i * 3));
    if (at.every((d) => d >= 0)) return [part];
    if (at.every((d) => d <= 0)) return [];
    const pos: number[] = [];
    const col: number[] = [];
    for (let t = 0; t < at.length; t += 3) {
      const cut: number[][] = [];
      for (let i = 0; i < 3; i++) {
        const [a, b] = [t + i, t + ((i + 1) % 3)];
        const [pa, pb] = [m.positions.subarray(a * 3, a * 3 + 3), m.positions.subarray(b * 3, b * 3 + 3)];
        if (at[a]! >= 0) cut.push([...pa]);
        if (at[a]! * at[b]! < 0) cut.push([...pa].map((v, k) => v + ((pb[k]! - v) * at[a]!) / (at[a]! - at[b]!)));
      }
      for (let i = 1; i + 1 < cut.length; i++) {
        pos.push(...cut[0]!, ...cut[i]!, ...cut[i + 1]!);
        for (let k = 0; k < 3; k++) col.push(...m.colours.subarray(t * 3, t * 3 + 3));
      }
    }
    return pos.length ? [{ ...m, positions: new Float32Array(pos), colours: new Float32Array(col) }] : [];
  });
}

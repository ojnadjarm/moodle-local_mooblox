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
  return mesh(painted(pos, tinted(pos.length / 3, colour)), tag);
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

/** The eight corners of a block with chamfered edges, seen from above. */
const corners = ([x0, x1, z0, z1]: readonly [number, number, number, number], k: number): [number, number][] =>
  [[x1 - k, z1], [x1, z1 - k], [x1, z0 + k], [x1 - k, z0], [x0 + k, z0], [x0, z0 + k], [x0, z1 - k], [x0 + k, z1]];

/** A chamfered block of stacked bands: `edges` are their heights from below, one colour each. An `open` one has no top and bottom, for round something. */
export function bands(bone: BoneName, sides: readonly [number, number, number, number], bevel: number, edges: readonly number[], colours: readonly number[], open = false): MeshPart {
  const paint = (p: Vector3): number => colours[Math.max(0, edges.findIndex((y) => y > p.y) - 1)] ?? colours[colours.length - 1]!;
  const m = mesh(skin(edges.map((y) => corners(sides, bevel).map(([x, z]) => new Vector3(x, y, z))), paint), undefined, bone);
  const walls = (edges.length - 1) * 8 * 2 * 9;
  return open ? { ...m, positions: m.positions.subarray(0, walls), colours: m.colours.subarray(0, walls) } : m;
}

/** One colour for `count` vertices. */
export function tinted(count: number, colour: number): number[] {
  const { r, g, b } = new Color(colour);
  return Array.from({ length: count }, () => [r, g, b]).flat();
}

/** One leg's half of a skirt through `cuts` ([height, half width, half depth], from the top): it swings with the leg. `lining` is seen from below. With `fold`, pleats in two tones. It reaches `over` the middle, so that what it covers never shows through. */
export function drape(side: 1 | -1, cuts: readonly P3[], colour: number, lining: number, fold?: number, over = 0.006): MeshPart {
  const pleats = 4;
  const ring = ([y, w, d]: P3): Vector3[] => {
    if (fold === undefined) return ([[-over, d], [w - 0.08, d], [w, d - 0.08], [w, 0.08 - d], [w - 0.08, -d], [-over, -d]] as const).map(([x, z]) => new Vector3(side * x, y, z));
    const path = [[-over, d], [w, d], [w, -d], [-over, -d]] as const;
    const at = path.slice(1).flatMap(([x, z], i) => Array.from({ length: pleats }, (_, k) => {
      const [a, b] = path[i]!;
      const out = k % 2 ? 0.03 : 0;
      return new Vector3(side * (a + ((x - a) * k) / pleats + (i === 1 ? out : 0)), y, b + ((z - b) * k) / pleats + (i === 0 ? out : i === 2 ? -out : 0));
    }));
    return [...at, new Vector3(-over * side, y, -d)];
  };
  const paint = (_: Vector3, n: Vector3): number => {
    if (n.y < -0.9) return lining;
    return fold === undefined || (Math.abs(n.x) > Math.abs(n.z) ? n.z : n.x * side) > 0 ? colour : fold;
  };
  return mesh(skin(cuts.map(ring), paint), undefined, side > 0 ? 'leg-left' : 'leg-right');
}

/** Flat hexagons of radius `r` facing `out` ([x, y, z] each, a direction along z or x). */
export function dots(bone: BoneName, at: readonly { readonly p: P3; readonly out: 'front' | 'back' | 'left' | 'right' }[], r: number, colour: number): MeshPart {
  const pos: number[] = [];
  for (const { p: [x, y, z], out } of at) {
    const turn = out === 'front' || out === 'right' ? 1 : -1;
    const rim = (k: number): number[] => {
      const a = (turn * k * Math.PI) / 3;
      const [u, v] = [Math.cos(a) * r, Math.sin(a) * r];
      return out === 'front' || out === 'back' ? [x + u, y + v, z] : [x, y + v, z - u];
    };
    for (let k = 1; k < 5; k++) pos.push(...rim(0), ...rim(k), ...rim(k + 1));
  }
  return mesh(painted(pos, tinted(pos.length / 3, colour)), undefined, bone);
}

/** `part` on another bone. */
export const onBone = (bone: BoneName, part: MeshPart): MeshPart => ({ ...part, bone });

/** Cloth through rows of points, from the top, seen from both sides: `paint` a colour per cell on the side that faces away from the kid, `lining` on the other. */
export function sheet(bone: BoneName, rows: readonly (readonly P3[])[], paint: (row: number, cell: number) => number, lining: (row: number) => number): MeshPart {
  const pos: number[] = [];
  const col: number[] = [];
  const [u, v] = [new Vector3(), new Vector3()];
  const tri = (a: P3, b: P3, c: P3, hex: number): void => {
    u.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(v.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]));
    if (u.lengthSq() < 1e-12) return;
    pos.push(...a, ...b, ...c);
    col.push(...tinted(3, hex));
  };
  for (let r = 0; r + 1 < rows.length; r++) {
    for (let i = 0; i + 1 < rows[r]!.length; i++) {
      const [a, b, c, d] = [rows[r]![i]!, rows[r]![i + 1]!, rows[r + 1]![i + 1]!, rows[r + 1]![i]!];
      const away = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) < 0;
      const [out, inside] = [paint(r, i), lining(r)];
      tri(a, b, c, away ? out : inside), tri(a, c, d, away ? out : inside);
      tri(c, b, a, away ? inside : out), tri(d, c, a, away ? inside : out);
    }
  }
  return mesh(painted(pos, col), undefined, bone);
}

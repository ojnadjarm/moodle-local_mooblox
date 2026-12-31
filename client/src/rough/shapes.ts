import { Color, IcosahedronGeometry, type BufferGeometry } from 'three';
import type { BoneName, MeshPart } from '../player/character/parts';
import { block, join, limb, painted } from '../world/loft';

export type P3 = readonly [number, number, number];

/** Loft geometry as one character part on `bone`. */
export function part(bone: BoneName, ...g: BufferGeometry[]): MeshPart {
  const all = join(g);
  return { kind: 'mesh', bone, positions: all.getAttribute('position').array as Float32Array, colours: all.getAttribute('color').array as Float32Array };
}

/** Cloth through rows of points, seen from both sides; one colour per cell, `back` for the other side. */
export function cloth(rows: readonly (readonly P3[])[], paint: number | ((r: number, c: number) => number), back?: number): BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const k = new Color();
  const quad = (a: P3, b: P3, c: P3, d: P3, hex: number): void => {
    k.set(hex);
    for (const p of [a, b, c, a, c, d]) pos.push(...p), col.push(k.r, k.g, k.b);
  };
  for (let r = 0; r + 1 < rows.length; r++) {
    for (let c = 0; c + 1 < rows[r]!.length; c++) {
      const [a, b, d, e] = [rows[r]![c]!, rows[r + 1]![c]!, rows[r + 1]![c + 1]!, rows[r]![c + 1]!];
      const hex = typeof paint === 'number' ? paint : paint(r, c);
      quad(a, b, d, e, hex), quad(e, d, b, a, back ?? hex);
    }
  }
  return painted(pos, col);
}

/** A flat star (or any pointed badge) round `at` in the plane of `u` and `v`, seen from both sides. */
export function star(at: P3, r: number, colour: number, u: P3 = [1, 0, 0], v: P3 = [0, 1, 0], points = 5, inner = 0.45): BufferGeometry {
  const k = new Color(colour);
  const pos: number[] = [];
  const on = (i: number): P3 => {
    const a = (i / (points * 2)) * Math.PI * 2;
    const [s, c] = [Math.sin(a) * r * (i % 2 ? inner : 1), Math.cos(a) * r * (i % 2 ? inner : 1)];
    return [at[0] + u[0] * s + v[0] * c, at[1] + u[1] * s + v[1] * c, at[2] + u[2] * s + v[2] * c];
  };
  for (let i = 0; i < points * 2; i++) for (const p of [at, on(i), on(i + 1), at, on(i + 1), on(i)]) pos.push(...p);
  return painted(pos, Array.from({ length: pos.length / 3 }, () => [k.r, k.g, k.b]).flat());
}

/** A faceted ball. */
export function ball(x: number, y: number, z: number, r: number, colour: number, detail = 1): BufferGeometry {
  const g = new IcosahedronGeometry(r, detail);
  const k = new Color(colour);
  const p = Array.from(g.getAttribute('position').array);
  return painted(p.map((v, i) => v + [x, y, z][i % 3]!), Array.from({ length: p.length / 3 }, () => [k.r, k.g, k.b]).flat());
}

/** A chunk of hair from its root to a narrow tip. */
export function lock(root: P3, tip: P3, r: number, colour: number, mid?: P3): BufferGeometry {
  const m = mid ?? ([0, 1, 2].map((i) => (root[i]! + tip[i]!) / 2) as unknown as P3);
  return limb([[...root, r], [...m, r * 0.85], [...tip, r * 0.18]], colour, 4);
}

/** A string of blocks along a path (braid, beads, chain), two colours in turn. */
export function beads(path: readonly P3[], size: number, a: number, b: number): BufferGeometry[] {
  return path.map(([x, y, z], i) => block(size * (i % 2 ? 0.86 : 1), size, size * (i % 2 ? 0.86 : 1), i % 2 ? b : a, x, y, z, 0.8));
}

export { block, limb, join };
export { loft, plate, skin, tag, painted } from '../world/loft';

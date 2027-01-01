import { Color, Vector3, type BufferGeometry } from 'three';
import { limb, painted, skin } from '../world/loft';
import { mergeParts } from './creatures';

/** A lily's leaf: notched, folded along its veins, its edge turned up. */
function pad(x: number, z: number, r: number, turn: number, y = 0.05): BufferGeometry {
  const [pos, col]: [number[], number[]] = [[], []];
  const rim = (i: number, k: number, h: number): number[] => [x + Math.cos(turn + 0.22 + i * 0.731) * r * k, y + h + (i % 2) * 0.025, z + Math.sin(turn + 0.22 + i * 0.731) * r * k];
  const tri = (colour: number, ...p: number[][]): void => {
    pos.push(...p.flat());
    for (let i = 0; i < 3; i++) col.push(...new Color(colour).toArray());
  };
  for (let i = 0; i < 8; i++) {
    tri(i % 2 ? 0x2f8a3c : 0x3f9c42, [x, y - 0.01, z], rim(i + 1, 0.93, 0), rim(i, 0.93, 0));
    tri(0x8fca58, rim(i, 0.93, 0), rim(i + 1, 0.93, 0), rim(i + 1, 1.03, 0.07)), tri(0x8fca58, rim(i, 0.93, 0), rim(i + 1, 1.03, 0.07), rim(i, 1.03, 0.07));
  }
  return painted(pos, col);
}

/** A water lily in flower: two rows of cupped petals round a golden heart. */
function lily(x: number, z: number, r: number): BufferGeometry[] {
  const petals = (n: number, out: number, up: number, turn: number, light: number, dark: number): BufferGeometry[] => Array.from({ length: n }, (_, i) => {
    const a = turn + (i / n) * Math.PI * 2;
    const p = (k: number, h: number, side = 0): Vector3 => new Vector3(x + Math.cos(a + side) * r * k, 0.1 + r * h, z + Math.sin(a + side) * r * k);
    const w = Math.PI / n;
    return skin([[p(0.12, 0), p(out * 0.62, up * 0.42, w), p(out, up), p(out * 0.62, up * 0.42, -w)], [p(0.06, 0.1), p(out * 0.56, up * 0.5, w * 0.8), p(out, up), p(out * 0.56, up * 0.5, -w * 0.8)]], (q) => (Math.hypot(q.x - x, q.z - z) > r * out * 0.55 ? light : dark));
  });
  const heart = Array.from({ length: 6 }, (_, i) => [Math.cos(i * 1.047), Math.sin(i * 1.047)] as const);
  return [
    ...petals(7, 1, 0.42, 0, 0xffe3ee, 0xff9ecb),
    ...petals(5, 0.62, 0.78, 0.4, 0xfff6fa, 0xffb6d8),
    skin([heart.map(([c, s]) => new Vector3(x + c * r * 0.2, 0.1 + r * 0.1, z + s * r * 0.2)), heart.map(([c, s]) => new Vector3(x + c * r * 0.24, 0.1 + r * 0.46, z + s * r * 0.24))], (_, n) => (n.y > 0.5 ? 0xffe27a : 0xf0a832), 'last'),
  ];
}

/** Lily leaves on the swell, one in flower and one in bud. */
export function lilyClump(): BufferGeometry {
  const bud = (k: number, y: number): Vector3[] => Array.from({ length: 5 }, (_, i) => new Vector3(0.72 + Math.cos(i * 1.257) * k, y, 0.62 + Math.sin(i * 1.257) * k));
  return mergeParts([
    pad(-0.35, -0.2, 0.82, 0.5), pad(0.86, -0.34, 0.5, 2.6), pad(0.36, 0.86, 0.58, 4.4), pad(-0.95, 0.85, 0.36, 1.4),
    ...lily(-0.3, -0.16, 0.56),
    skin([bud(0.03, 0), bud(0.04, 0.24), bud(0.13, 0.36), bud(0.09, 0.52), bud(0.01, 0.62)], (p) => (p.y < 0.34 ? 0x4f9a48 : p.y < 0.46 ? 0xff9ecb : 0xffe3ee), 'last'),
  ]);
}

/** The lilies in few triangles, for far off. */
export const lilyFar = (): BufferGeometry => mergeParts([
  ...[[-0.35, -0.2, 0.82], [0.86, -0.34, 0.5], [0.36, 0.86, 0.58], [-0.95, 0.85, 0.36]].map(([x, z, r]) => skin([Array.from({ length: 6 }, (_, i) => new Vector3(x! + Math.cos(i * 1.047) * r!, 0.07, z! - Math.sin(i * 1.047) * r!))], 0x3f9c42, 'last')),
  limb([[-0.3, 0.08, -0.16, 0.14], [-0.3, 0.42, -0.16, 0.46]], (_, n) => (n.y > 0.5 ? 0xffd3e6 : 0xff9ecb), 5),
]);

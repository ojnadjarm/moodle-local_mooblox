import { Color, Vector3, type BufferGeometry } from 'three';
import { facet, rock } from '../world/landmarks/shapes';
import { block, limb, painted, skin } from '../world/loft';

/** The lamp's height on the tower. */
export const LIGHTHOUSE = { lampY: 6.6 } as const;

/** The harbour light: one ribbon of red winding up a flared white tower, a railed gallery, a keeper's door. */
export function lighthouseParts(): BufferGeometry[] {
  const [WHITE, RED, INK, GOLD] = [0xfffaf0, 0xff5a30, 0x2b3a55, 0xf6c445];
  const sides = 12;
  const rows = 10;
  const radius = (t: number): number => 0.86 + 0.75 * (1 - t) ** 2.2;
  const pos: number[] = [];
  const col: number[] = [];
  const c = new Color();
  const at = (i: number, k: number): number[] => [Math.cos(((i + k * 0.9) / sides) * Math.PI * 2) * radius(k / rows), 0.8 + (k / rows) * 5, Math.sin(((i + k * 0.9) / sides) * Math.PI * 2) * radius(k / rows)];
  for (let k = 0; k < rows; k++) {
    for (let i = 0; i < sides; i++) {
      const [a, b, d, e] = [at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1)];
      for (const t of [[a, e, b], [b, e, d]]) {
        pos.push(...t.flat());
        c.set(i % 6 < 3 ? RED : WHITE);
        for (let q = 0; q < 3; q++) col.push(c.r, c.g, c.b);
      }
    }
  }
  const out: BufferGeometry[] = [painted(pos, col)];
  const y = 5.8;
  out.push(skin([[1.75, 0], [1.75, 0.55], [1.5, 0.85]].map(([r, h]) => Array.from({ length: 10 }, (_, i) => new Vector3(Math.cos((i / 10) * 6.2832) * r!, h!, Math.sin((i / 10) * 6.2832) * r!))), 0xd2bc9a));
  const drum = (r0: number, r1: number, y0: number, y1: number, colour: number): BufferGeometry => skin([[r0, y0], [r1, y1]].map(([r, h]) => Array.from({ length: 10 }, (_, i) => new Vector3(Math.cos((i / 10) * 6.2832) * r!, h!, Math.sin((i / 10) * 6.2832) * r!))), colour);
  out.push(drum(0.9, 1.4, y - 0.3, y, INK), drum(1.4, 1.4, y, y + 0.1, INK));
  for (let k = 0; k < 10; k++) {
    const [a, b] = [(k / 10) * 6.2832, ((k + 1) / 10) * 6.2832];
    out.push(block(0.06, 0.6, 0.06, INK, Math.cos(a) * 1.32, y + 0.38, Math.sin(a) * 1.32), limb([[Math.cos(a) * 1.32, y + 0.68, Math.sin(a) * 1.32, 0.045], [Math.cos(b) * 1.32, y + 0.68, Math.sin(b) * 1.32, 0.045]], INK, 3));
  }
  for (let k = 0; k < 5; k++) out.push(block(0.07, 1.0, 0.07, INK, Math.cos(k * 1.2566) * 0.68, y + 0.6, Math.sin(k * 1.2566) * 0.68));
  out.push(drum(0.62, 0.62, y + 0.1, y + 0.3, RED), drum(1.0, 0.62, y + 1.1, y + 1.45, RED), drum(0.62, 0.05, y + 1.45, y + 1.95, RED), facet(rock(0.17, GOLD, 0, y + 2.05, 0, 1), GOLD));
  for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    out.push(block(0.62, 1.05, 0.16, 0x7a4a2c, 0, 1.4, 1.42).rotateY(a), block(0.34, 0.46, 0.14, INK, 0, 3.5, 1.02).rotateY(a + 0.8));
  }
  return out;
}

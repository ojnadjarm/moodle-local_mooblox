import { ExtrudeGeometry, Path, Shape, Vector3, type BufferGeometry } from 'three';
import { DECK_Y, WATER_Y } from '../world/dressing';
import { facet } from '../world/landmarks/shapes';
import { block, limb, painted, skin, tag, type Paint } from '../world/loft';
import type { LookPalette } from '../world/look';
import { Surface } from '../world/surfaces';
import { Color } from 'three';
import { PIER_HEAD, PORT } from './ports';
import { quayBack } from '../world/quay-edge';

/** Everything here is in the port's own space: x to the right (`v`), y up, z out to sea (`u`). */

const FOOT = WATER_Y - 0.6;
/** Half the grand stair's width (m). */
export const STAIR_HALF = 2.3;
/** The quay's two arches: the middle of each, half its width, and where its curve springs. */
const VAULT = { v: 5.35, w: 1.95, spring: WATER_Y + 0.55 } as const;

/** Flat coloured polygons lying at `y`, each wound to face up. */
export function flat(y: number, polys: readonly { readonly at: readonly (readonly [number, number])[]; readonly colour: number }[]): BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const c = new Color();
  for (const { at, colour } of polys) {
    c.set(colour);
    for (let i = 1; i + 1 < at.length; i++) {
      const [a, b, d] = [at[0]!, at[i]!, at[i + 1]!];
      const up = (b[1] - a[1]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[1] - a[1]) > 0;
      for (const q of up ? [a, b, d] : [a, d, b]) pos.push(q[0], y, q[1]), col.push(c.r, c.g, c.b);
    }
  }
  return painted(pos, col);
}

/** The quay: a stone front on two arches the sea runs in under, big corner blocks, a coping, and slabs round the walk from the stair to the gate. */
export function quayParts(half: number, radius: number, p: LookPalette, rand: () => number): { solid: BufferGeometry[]; trim: BufferGeometry[] } {
  const solid: BufferGeometry[] = [];
  const trim: BufferGeometry[] = [];
  const front = PORT.quay;
  const back = quayBack(radius, half);
  const { w, spring } = VAULT;
  const v0 = VAULT.v + (half - 8.6) / 2;
  const face = new Shape();
  face.moveTo(-half, FOOT), face.lineTo(half, FOOT), face.lineTo(half, DECK_Y), face.lineTo(-half, DECK_Y), face.closePath();
  for (const v of [-v0, v0]) {
    const hole = new Path();
    hole.moveTo(v - w, FOOT + 0.02), hole.lineTo(v - w, spring);
    hole.absarc(v, spring, w, Math.PI, 0, true);
    hole.lineTo(v + w, FOOT + 0.02), hole.closePath();
    face.holes.push(hole);
  }
  solid.push(tag(facet(new ExtrudeGeometry(face, { depth: front - back - 0.3, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, back), 0xe6d3b2), Surface.brick));
  // Voussoirs round the arches with a proud keystone, a water-dark plinth, quoins at the corners.
  for (const v of [-v0, v0]) {
    for (let k = 0; k < 9; k++) {
      const key = k === 4;
      const a = ((k + 0.5) / 9) * Math.PI;
      const g = block(0.78, 0.5, key ? 0.72 : 0.5, k % 2 ? p.trim : p.stoneDark, 0, 0, 0, key ? 0.8 : 1).scale(key ? 1.3 : 1, key ? 1.25 : 1, 1).rotateZ(a - Math.PI / 2);
      trim.push(tag(g.translate(v + Math.cos(a) * (w + 0.24), spring + Math.sin(a) * (w + 0.24), front - 0.18), Surface.rock));
    }
  }
  for (const s of [-1, 1]) {
    for (let k = 0; k < 6; k++) trim.push(tag(block(k % 2 ? 0.8 : 1.2, 0.56, 0.8, k % 2 ? p.stoneDark : p.trim, s * (half - (k % 2 ? 0.35 : 0.55)), FOOT + 0.3 + k * 0.6, front - 0.3), Surface.rock));
  }
  // The coping: chunky cream stones along the sea edge and both sides, open at the stair.
  const cope = (x: number, z: number, w0: number, d: number): void => void solid.push(tag(block(w0 - 0.05, 0.34, d - 0.05, rand() < 0.35 ? 0xf0dfc0 : p.trim, x, DECK_Y + 0.05, z, 1.06), Surface.rock));
  for (const s of [-1, 1]) {
    const n = Math.round((half - STAIR_HALF - 0.5) / 1.3);
    const long = (half + 0.15 - STAIR_HALF - 0.5) / n;
    for (let k = 0; k < n; k++) cope(s * (STAIR_HALF + 0.5 + long * (k + 0.5)), front - 0.1, long, 0.6);
    const m = Math.round((front - back - 0.4) / 1.3);
    const deep = (front - 0.4 - back) / m;
    for (let k = 0; k < m; k++) cope(s * (half - 0.12), back + deep * (k + 0.5), 0.55, deep);
  }
  // Paving: brick from the stair through the gate, stone slabs in broken bond on both wings.
  const slabs: { at: [number, number][]; colour: number }[] = [];
  const edge = (v: number): number => quayBack(radius, v) + 0.45;
  slabs.push({ at: [[-STAIR_HALF, edge(STAIR_HALF)], [STAIR_HALF, edge(STAIR_HALF)], [STAIR_HALF, front], [-STAIR_HALF, front]], colour: p.path[0] ?? p.trim });
  const rows = 4;
  for (const s of [-1, 1]) {
    const wide = (half - 0.4 - STAIR_HALF) / rows;
    for (let r = 0; r < rows; r++) {
      const [a, b] = [STAIR_HALF + r * wide, STAIR_HALF + (r + 1) * wide];
      let z = front - 0.35;
      for (let long = r % 2 ? 0.8 : 1.6; z > edge(a) + 0.2; long = 1.5 + rand() * 0.5) {
        const to = Math.max(edge(b), z - long);
        slabs.push({ at: [[s * (a + 0.04), z], [s * (b - 0.04), z], [s * (b - 0.04), to + 0.06], [s * (a + 0.04), Math.max(edge(a), z - long) + 0.06]], colour: [0xe2d3b8, 0xd6c5a8, 0xecdfc6][Math.floor(rand() * 3)]! });
        z -= long;
      }
    }
  }
  trim.push(tag(flat(DECK_Y + 0.02, slabs), Surface.paving));
  // Newel stones at the stair's head and foot, a lamp bowl on each upper one.
  for (const s of [-1, 1]) {
    solid.push(tag(block(0.85, 1.15, 0.85, p.trim, s * (STAIR_HALF + 0.5), DECK_Y + 0.55, front - 0.25), Surface.rock), tag(block(1.05, 0.2, 1.05, p.stoneDark, s * (STAIR_HALF + 0.5), DECK_Y + 1.2, front - 0.25, 0.85), Surface.rock));
    solid.push(tag(limb([[s * (STAIR_HALF + 0.25), DECK_Y + 0.35, front, 0.3], [s * (STAIR_HALF + 0.25), PORT.stageY + 0.5, PORT.stage - 0.4, 0.3], [s * (STAIR_HALF + 0.25), PORT.stageY + 0.5, PORT.stage + 0.2, 0.3]], p.stoneDark, 4), Surface.rock));
  }
  return { solid, trim };
}

/** The compass rose let into the landing's planks, where a kid steps ashore. */
export function roseParts(p: LookPalette): BufferGeometry {
  const polys: { at: [number, number][]; colour: number }[] = [];
  const at = (a: number, r: number): [number, number] => [Math.sin(a) * r, PORT.step + Math.cos(a) * r];
  const n = 24;
  for (let k = 0; k < n; k++) polys.push({ at: [at((k / n) * Math.PI * 2, 1.42), at(((k + 1) / n) * Math.PI * 2, 1.42), at(((k + 1) / n) * Math.PI * 2, 1.24), at((k / n) * Math.PI * 2, 1.24)], colour: p.trim });
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    const [long, lit, shade] = k % 2 ? [0.8, 0x2fa39a, 0x1f7a78] as const : [1.2, p.trim, 0xd9654a] as const;
    polys.push({ at: [[0, PORT.step], at(a, long), at(a + 0.4, 0.42)], colour: lit }, { at: [[0, PORT.step], at(a, long), at(a - 0.4, 0.42)], colour: shade });
  }
  return tag(flat(PORT.stageY + 0.015, polys), Surface.plain);
}

/** The timber: the stage's planks and those of the piers on `sides` with round heads, beams under them, piles, and rope rails on every sea side. */
export function pierParts(p: LookPalette, rand: () => number, sides: readonly number[]): { solid: BufferGeometry[]; trim: BufferGeometry[] } {
  const solid: BufferGeometry[] = [];
  const trim: BufferGeometry[] = [];
  const y = PORT.stageY;
  const wood: Paint = (_, n) => (n.y < 0.5 ? p.woodDark : 0);
  const planks = (z0: number, z1: number, span: (z: number) => readonly [number, number]): void => {
    const n = Math.round((z1 - z0) / 0.46);
    const d = (z1 - z0) / n;
    for (let k = 0; k < n; k++) {
      const z = z0 + d * (k + 0.5);
      const [a, b] = span(z);
      const tone = [p.wood, p.wood, 0xc99a62, 0xa8743f][Math.floor(rand() * 4)]!;
      solid.push(tag(block(b - a, 0.2, d - 0.06, (q, m) => (m.y < 0.5 ? wood(q, m) : tone), (a + b) / 2, y - 0.1, z), Surface.wood));
    }
  };
  const { stageHalf, finger, fingerHalf: fh, stage, stageEnd } = PORT;
  // Joists right under the planks, so no step falls between two of them.
  const floor = (x0: number, x1: number, z0: number, z1: number): void => void solid.push(tag(block(x1 - x0, 0.08, z1 - z0, p.woodDark, (x0 + x1) / 2, y - 0.13, (z0 + z1) / 2), Surface.wood));
  planks(stage - 0.3, stageEnd, () => [-stageHalf, stageHalf]);
  floor(-stageHalf + 0.05, stageHalf - 0.05, stage - 0.3, stageEnd);
  const neck = PIER_HEAD.u - 1.4;
  for (const s of sides) {
    planks(stageEnd, neck, () => [s * finger - fh, s * finger + fh]);
    floor(s * finger - fh + 0.05, s * finger + fh - 0.05, stageEnd, neck);
    floor(s * PIER_HEAD.v - 1.2, s * PIER_HEAD.v + 1.2, neck, PIER_HEAD.u + 1.4);
    planks(neck, PIER_HEAD.u + PIER_HEAD.r, (z) => {
      const c = Math.sqrt(Math.max(0.05, PIER_HEAD.r ** 2 - (z - PIER_HEAD.u) ** 2));
      return [s * PIER_HEAD.v - c, s * PIER_HEAD.v + c];
    });
    // Beams along the piers and the landing's sea edge.
    for (const x of [finger - fh, finger + fh]) solid.push(tag(block(0.16, 0.3, neck - stageEnd, p.woodDark, s * x, y - 0.3, (stageEnd + neck) / 2), Surface.wood));
  }
  solid.push(tag(block(stageHalf * 2, 0.34, 0.18, p.woodDark, 0, y - 0.3, stageEnd - 0.05), Surface.wood));
  const pile = (x: number, z: number, up: number): void => {
    solid.push(tag(limb([[x, WATER_Y - 1.2, z, 0.27], [x, y + up, z, 0.2]], (q) => (q.y < WATER_Y + 0.5 ? 0x5d4a3a : p.woodDark), 6), Surface.wood));
    if (up > 0) trim.push(tag(limb([[x, y + up, z, 0.25], [x, y + up + 0.09, z, 0.25], [x, y + up + 0.2, z, 0.05]], p.trim, 6), Surface.plain));
  };
  const rope = (a: readonly [number, number], b: readonly [number, number]): void => {
    for (const h of [0.45, 0.85]) {
      const at = (t: number): [number, number, number, number] => [a[0] + (b[0] - a[0]) * t, y + h - 0.16 * Math.sin(Math.PI * t), a[1] + (b[1] - a[1]) * t, 0.045];
      trim.push(limb([at(0), at(0.33), at(0.67), at(1)], ROPE, 3));
    }
  };
  if (!sides.includes(-1)) {
    // The left arm is the rainbow's: a rope along the sea edge only.
    const [a, b] = [-stageHalf + 0.12, -3.3].map((x): [number, number] => [x, stageEnd - 0.15]) as [[number, number], [number, number]];
    for (const q of [a, b]) pile(...q, 1);
    rope(a, b);
  }
  for (const s of sides) {
    const out = s * (stageHalf - 0.12);
    const side = s * (finger + fh + 0.05);
    const rail: [number, number][] = [[out, stage + 0.1], [out, stageEnd - 0.15], [side, stageEnd + 0.15], [side, (stageEnd + neck) / 2], [side, neck + 0.1]];
    rail.forEach(([x, z], k) => {
      pile(x, z, 1);
      if (k) rope(rail[k - 1]!, [x, z]);
    });
    for (const z of [stageEnd + 0.4, (stageEnd + neck) / 2, neck + 0.4]) pile(s * (finger - fh), z, -0.24);
    for (const a of [0.2, 1.4, 2.6]) pile(s * PIER_HEAD.v + s * Math.sin(a) * (PIER_HEAD.r - 0.1), PIER_HEAD.u + Math.cos(a) * (PIER_HEAD.r - 0.1), -0.24);
  }
  return { solid, trim };
}

const ROPE = 0xe3cf9a;

/** The gate: an old boat turned over on two posts, its keel for a ridge. Local x across the walk, y from the quay. */
export function gateParts(half: number, y: number, accent: number, p: LookPalette): BufferGeometry[] {
  const long = half + 1.15;
  const hull = Array.from({ length: 9 }, (_, i) => {
    const t = -1 + i / 4;
    const beam = 1.25 * Math.sqrt(Math.max(0.03, 1 - Math.abs(t) ** 2.4));
    const low = y - 0.4 * t * t;
    const high = y + 1.45 - 1.25 * t * t * t * t;
    return [[beam, low], [beam * 1.02, low + 0.28], [beam * 0.82, low + (high - low) * 0.62], [0.12, high], [-0.12, high], [-beam * 0.82, low + (high - low) * 0.62], [-beam * 1.02, low + 0.28], [-beam, low]].map(([z, yy]) => new Vector3(t * long, yy!, z!));
  });
  const planks: Paint = (q, m) => {
    const up = (q.y - y + 0.4 * (q.x / long) ** 2) / (1.45 - 0.85 * (q.x / long) ** 4);
    return m.y < -0.4 ? p.woodDark : up < 0.3 ? 0x2f7fc4 : up < 0.62 ? 0xfdf6e6 : accent;
  };
  const out = [skin(hull, planks)];
  out.push(...Array.from({ length: 8 }, (_, i) => {
    const t = -1 + (i + 0.5) / 4;
    return tag(block(long / 4 + 0.02, 0.2, 0.2, p.woodDark, 0, 0, 0).rotateZ(-1.2 * t * t * t).translate(t * long, y + 1.47 - 1.25 * t * t * t * t, 0), Surface.wood);
  }));
  // Two oars leaning on the posts, and braces under the bows.
  for (const s of [-1, 1]) {
    out.push(tag(limb([[s * half, y - 1.0, 0, 0.09], [s * (half + 0.8), y - 0.18, 0, 0.09]], p.woodDark, 5), Surface.wood));
    out.push(tag(limb([[s * (half + 0.42), 0.05, 0.32, 0.055], [s * (half + 0.2), 2.6, 0.26, 0.055]], p.wood, 5), Surface.wood), block(0.3, 0.85, 0.06, 0xfdf6e6, s * (half + 0.16), 3.0, 0.25, 0.7));
  }
  return out;
}

import { BufferGeometry, Vector3 } from 'three';
import { join, skin, tag, type Paint } from './loft';
import type { LookPalette } from './look';
import { seededRandom } from './random';
import { Surface } from './surfaces';

/** How a stone stands: its sides, how far (m) it leans, how far (m) weed climbs it from the water, grass on its head, or only its plain shape. */
export interface StoneLook {
  readonly sides?: number;
  readonly lean?: number;
  readonly wet?: number;
  readonly turf?: boolean;
  readonly plain?: boolean;
}
/** A stone's outline: [height, width] of each cut, two ledges on the way up. */
const LEDGES = [[-0.2, 1.08], [0.3, 1], [0.36, 0.84], [0.68, 0.76], [0.74, 0.58], [1, 0.46]] as const;
const PLAIN = [[-0.2, 1.05], [0.5, 0.92], [1, 0.5]] as const;
const WEED = 0x6f7d4a;

/** The cliff's colours on a stone's faces: weed up to `wet`, light heads, sides in two browns. */
const stoneFace = (p: LookPalette, wet: number): Paint => (q, n) => {
  if (q.y < wet * 0.8 && n.y < 0.55) return WEED;
  if (n.y > 0.55) return p.cliffHigh;
  return Math.round(Math.atan2(n.z, n.x) * 2.2 + 20) % 3 ? p.cliffLow : p.path[2]!;
};

/** A weathered stone of the islands' own cliff, `r` wide and `h` tall about the origin: broad cut faces, worn ledges, weed where the sea wets it. */
export function seaStone(p: LookPalette, r: number, h: number, seed: number, { sides = 7, lean = 0, wet = 0, turf = false, plain = false }: StoneLook = {}): BufferGeometry {
  const rand = seededRandom(seed);
  const turn = rand() * 6;
  const way = rand() * 6;
  const corners = Array.from({ length: sides }, (_, i) => ({ a: turn + ((i + (rand() - 0.5) * 0.5) / sides) * Math.PI * 2, k: 0.82 + rand() * 0.3 }));
  const ring = (y: number, k: number): Vector3[] => corners.map((c, i) => {
    const q = r * c.k * k * (1 + (rand() - 0.5) * 0.1);
    return new Vector3(Math.cos(c.a) * q + Math.cos(way) * lean * y, h * y + Math.cos(c.a - way) * r * k * 0.16 * Math.max(0, y - wet / h) + (i % 2 ? 0.02 : 0), Math.sin(c.a) * q + Math.sin(way) * lean * y);
  });
  // A cut at the waterline, up and down from corner to corner, ends the weed.
  const [line, cuts] = [wet / h, plain ? PLAIN : LEDGES];
  const rings = [cuts[0], ...(wet ? [[line, 1]] : []), ...cuts.slice(1).filter(([y]) => y > line + 0.04)].map(([y, k]) => ring(y!, k!));
  if (wet) rings[1]!.forEach((v, i) => (v.y += (i % 2 ? -0.16 : 0.08) * wet));
  const body = tag(skin(rings, stoneFace(p, wet), 'last'), Surface.rock);
  if (!turf) return body;
  const head = rings.at(-1)!;
  const mid = head.reduce((s, v) => s.add(v), new Vector3()).divideScalar(sides);
  const out = (v: Vector3, k: number, up: number): Vector3 => v.clone().sub(mid).multiplyScalar(k).add(mid).add(new Vector3(0, up, 0));
  const u = Math.min(1, r);
  // Its hem hangs in tongues at the corners.
  const hem = head.flatMap((v, i) => (plain ? [v] : [v, v.clone().lerp(head[(i + 1) % sides]!, 0.5)]));
  const grass: Paint = (_, n) => (n.y > 0.5 ? p.grass : p.grassLight);
  const edge = (v: Vector3): Vector3 => out(v, 1.26, 0.06 * u);
  const cap = join([skin([hem.map((v, i) => out(v, 1.3, i % 2 ? -0.08 * u : -0.12 * u - h * 0.14)), hem.map(edge)], grass, 'none'), skin([head.map(edge), head.map((v) => out(v, 0.5, 0.17 * u))], grass, 'last')]);
  return join([body, tag(cap, Surface.grass)]);
}

/** What stands in the water of the rock arch, as circles: its two pillars, and the stones at their outer feet. */
export const ARCH_FEET = { pillars: [{ x: -10.3, z: 0, r: 3.4 }, { x: 10.3, z: 0, r: 3.4 }], stones: [{ x: -12, z: 3.2, r: 1.5 }, { x: 12.2, z: -3.2, r: 1.3 }] } as const;
/** The arch's cuts from foot to foot: [x, y, tilt (degrees, 0 upwards, 90 to the right), half its thickness, half its depth]; two ledges up each pillar. */
const ARCH = [
  [-10.3, -1.5, 0, 3.1, 3.1], [-10.3, 1.25, 0, 3.0, 3.0], [-10.3, 4.4, 0, 2.95, 2.95], [-10.4, 4.65, 0, 2.4, 2.5], [-10.5, 8.3, 4, 2.6, 2.7], [-10.4, 8.6, 6, 2.15, 2.3],
  [-10.1, 11.6, 20, 2.5, 2.5], [-8.5, 14.6, 46, 2.9, 2.8], [-5.2, 16.5, 76, 2.95, 2.6], [-3.6, 16.1, 88, 2.35, 2.2], [0.5, 15.7, 95, 2.1, 1.95], [4.6, 14.8, 108, 2.0, 2.3],
  [8.3, 12.8, 136, 2.35, 2.5], [9.9, 9.6, 163, 2.0, 2.1], [10.1, 6.1, 177, 2.15, 2.2], [10.2, 5.85, 180, 2.6, 2.6], [10.3, 2.9, 180, 2.5, 2.6], [10.3, 2.65, 180, 2.95, 2.95], [10.3, 1.25, 180, 3.0, 3.05], [10.3, -1.5, 180, 3.1, 3.1],
] as const;
/** The cuts its grass lies over, and the corners of a cut (degrees, 0 on the inside). */
const ARCH_TURF = [6, 13] as const;
const CORNERS = [24, 72, 118, 156, 204, 242, 288, 336] as const;

/** A natural arch of the islands' cliff about the origin, wide and high enough for every boat along z: ledged pillars with a weed line, grass over its back. */
export function rockArch(p: LookPalette): BufferGeometry {
  const rand = seededRandom(3361);
  const wet = 1.25;
  const at = ([x, y, tilt]: (typeof ARCH)[number], inward: number, z: number): Vector3 => {
    const a = (tilt * Math.PI) / 180;
    return new Vector3(x + Math.cos(a) * inward, y - Math.sin(a) * inward, z);
  };
  const rough = CORNERS.map(() => 0.96 + rand() * 0.1);
  const rings = ARCH.map((c, i) => CORNERS.map((d, k) => {
    const [a, q] = [(d * Math.PI) / 180, rough[k]! * (k > 1 && k < 6 ? 0.9 + rand() * 0.18 : 0.95 + rand() * 0.1)];
    const v = at(c, Math.cos(a) * c[3] * q, Math.sin(a) * c[4] * q);
    return c[1] === wet ? v.setY(wet + (k % 2 ? -0.3 : 0.12)) : i && i + 1 < ARCH.length ? v.setY(v.y + (rand() - 0.5) * 0.12) : v;
  }));
  const [from, to] = ARCH_TURF;
  const turf = ARCH.slice(from, to + 1).map((c, i, all) => {
    const end = i === 0 || i + 1 === all.length;
    const [thick, deep] = [c[3], c[4] * (end ? 0.7 : 1)];
    const hem = (side: number): Vector3 => at(c, -thick * 0.5 + ((i + (side > 0 ? 1 : 0)) % 2 ? 0.9 : -0.1), side * (deep * 1.02 + 0.12));
    return [hem(-1), at(c, -thick * 0.78 - 0.1, -deep * 0.95), at(c, -thick * 1.06 - (end ? 0 : 0.15 + rand() * 0.35), -deep * 0.4), at(c, -thick * 1.06 - (end ? 0 : 0.15 + rand() * 0.35), deep * 0.4), at(c, -thick * 0.78 - 0.1, deep * 0.95), hem(1)];
  });
  const stone = ({ x, z, r }: { readonly x: number; readonly z: number; readonly r: number }, h: number, seed: number): BufferGeometry => seaStone(p, r * 0.8, h, seed, { sides: 6, wet: 0.7, turf: h > 2 }).translate(x, 0, z);
  return join([
    tag(skin(rings, stoneFace(p, wet), 'none'), Surface.rock),
    tag(skin(turf, (_, n) => (n.y > 0.5 ? p.grass : p.grassLight)), Surface.grass),
    stone(ARCH_FEET.stones[0], 4.6, 71), stone(ARCH_FEET.stones[1], 1.7, 12),
  ]);
}

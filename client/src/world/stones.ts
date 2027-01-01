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
  const face: Paint = (q, n) => {
    if (q.y < wet * 0.8 && n.y < 0.55) return WEED;
    if (n.y > 0.55) return p.cliffHigh;
    return Math.round(Math.atan2(n.z, n.x) * 2.2 + 20) % 3 ? p.cliffLow : p.path[2]!;
  };
  // A cut at the waterline, up and down from corner to corner, ends the weed.
  const [line, cuts] = [wet / h, plain ? PLAIN : LEDGES];
  const rings = [cuts[0], ...(wet ? [[line, 1]] : []), ...cuts.slice(1).filter(([y]) => y > line + 0.04)].map(([y, k]) => ring(y!, k!));
  if (wet) rings[1]!.forEach((v, i) => (v.y += (i % 2 ? -0.16 : 0.08) * wet));
  const body = tag(skin(rings, face, 'last'), Surface.rock);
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

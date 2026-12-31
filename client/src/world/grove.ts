import { Vector3, type BufferGeometry } from 'three';
import { bakeAo } from './landmarks/shapes';
import { join, limb, skin, type Paint } from './loft';
import { seededRandom } from './random';

const LEAF = { top: 0x93d062, side: 0x63bd63, under: 0x43a06b } as const;
const BARK = 0x8a5636;

/** One cushion of leaves: seven cut faces round, lit on top, dark below. */
function cushion(x: number, y: number, z: number, r: number, h: number, random: () => number): BufferGeometry {
  const jitter = Array.from({ length: 7 }, () => 0.92 + random() * 0.16);
  const turn = random() * 6;
  const ring = (k: number, up: number): Vector3[] => jitter.map((j, i) => {
    const a = turn + (i / 7) * Math.PI * 2;
    return new Vector3(x + Math.cos(a) * r * k * j, y + up * h, z + Math.sin(a) * r * k * j);
  });
  const paint: Paint = (_, n) => (n.y > 0.45 ? LEAF.top : n.y < -0.2 ? LEAF.under : LEAF.side);
  return skin([ring(0.6, -0.42), ring(1, -0.12), ring(0.9, 0.22), ring(0.45, 0.56)], paint);
}

/** A cloud pine `h` high on y = 0: a leaning trunk under three cushions, one outline from every side. */
export function pine(h: number, random: () => number): BufferGeometry {
  const a = random() * Math.PI * 2;
  const lean = (k: number): readonly [number, number] => [Math.cos(a) * k * h * 0.09, Math.sin(a) * k * h * 0.09];
  const [m, t] = [lean(1), lean(-0.4)];
  return join([
    limb([[0, -0.1, 0, h * 0.062], [m[0], h * 0.32, m[1], h * 0.045], [t[0], h * 0.8, t[1], h * 0.025]], BARK, 6),
    cushion(m[0] * 1.6, h * 0.44, m[1] * 1.6, h * 0.31, h * 0.31, random),
    cushion(t[0] * 1.8, h * 0.68, t[1] * 1.8, h * 0.245, h * 0.28, random),
    cushion(t[0] * 0.4, h * 0.87, t[1] * 0.4, h * 0.165, h * 0.25, random),
  ]);
}

/** Three pines as one group: tall, middle, small. */
export function grove(seed: number): { readonly geometry: BufferGeometry; readonly trunks: readonly (readonly [number, number])[] } {
  const random = seededRandom(seed);
  const base = random() * Math.PI * 2;
  const spots = ([[0, 0, 6.2], [2.3, 0, 4.3], [2.1, 1.9, 2.9]] as const).map(([d, da, h]) => [Math.cos(base + da) * d, Math.sin(base + da) * d, h] as const);
  return {
    geometry: bakeAo(join(spots.map(([x, z, h]) => pine(h, random).translate(x, 0, z))), 0, 1, 0.3),
    trunks: spots.map(([x, z]) => [x, z] as const),
  };
}

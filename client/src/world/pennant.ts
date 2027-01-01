import { Color, OctahedronGeometry, type BufferGeometry } from 'three';
import { clothWeights } from './flag-cloth';
import { facet, lathe } from './landmarks/shapes';
import { join, limb, painted, tag } from './loft';
import { sceneryGeometry } from './scenery';
import { Surface } from './surfaces';

const [TEAL, CREAM] = [new Color(0x1f9c94), new Color(0xfff1cf)];
const STEPS = 6;

/** A flag on its pole, 1 m tall about the pole's foot: a swallow-tailed cloth in the ports' teal with a cream band, a brass ball on top. */
export function pennant(): BufferGeometry {
  const [pos, col]: [number[], number[]] = [[], []];
  const at = (i: number, k: number): number[] => [0.02 + (i / STEPS) * (Math.abs(k) > 0.5 ? 0.64 : 0.48), 0.79 + k * 0.17 * (1 - i * 0.045), 0];
  [-1, -0.36, 0.36].forEach((low, row) => {
    const high = [-0.36, 0.36, 1][row]!;
    for (let i = 0; i < STEPS; i++) {
      const [a, b, c, d] = [at(i, low), at(i + 1, low), at(i + 1, high), at(i, high)];
      for (const t of [[a, b, c], [a, c, d], [a, c, b], [a, d, c]]) for (const p of t) pos.push(...p!), col.push(...(row === 1 ? CREAM : TEAL).toArray());
    }
  });
  return clothWeights(sceneryGeometry(join([
    tag(limb([[0, 0, 0, 0.022], [0, 0.985, 0, 0.014]], 0x8a5636, 6), Surface.wood),
    lathe([[0.05, 0], [0.05, 0.025], [0.026, 0.05]], 6, 0xd9a441, 0, 0, 0, false),
    facet(new OctahedronGeometry(0.032), 0xf6c445, 0, 1, 0),
    tag(painted(pos, col), Surface.cloth),
  ])));
}

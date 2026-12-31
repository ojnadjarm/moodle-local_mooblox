import { CircleGeometry, Mesh, OctahedronGeometry, TorusGeometry, type Texture } from 'three';
import { lathe } from '../../landmarks/shapes';
import type { MaterialKit } from '../../material-kit';
import type { Mover } from '../activity-prop';
import { bar, board, carve, dot, stone, tone } from '../craft';
import { Parts } from '../parts';
import { ball, jigsaw, poly, PropColour as C } from '../prop-shapes';
import { at, goldStar, prize } from './motion';

/** What a plugin's purpose puts at the foot of its coin, so what you do there still reads. */
export const FEET: Readonly<Record<string, (p: Parts, c: number, f: Parts) => void>> = {
  // Two bound books.
  content: (p, c, f) => {
    for (const [i, k] of [c, C.teal].entries()) {
      const g = new Parts().box(0.92, 0.06, 0.62, k, 0, 0.03, 0).box(0.92, 0.06, 0.62, k, 0, 0.23, 0).box(0.84, 0.15, 0.54, C.page, 0.02, 0.13, 0).box(0.07, 0.24, 0.62, tone(k, 0.8), -0.45, 0.13, 0);
      p.append(g, 0, i * 0.26, 0, i * 0.3 - 0.1);
    }
    for (const y of [0.09, 0.13, 0.17]) f.flat(0.84, 0.014, C.creamShade, 0.02, y, 0.275, -0.1);
  },
  // A desk bell.
  assessment: (p, c) => void p.add(lathe([[0.44, 0], [0.42, 0.12], [0, 0.14]], 10, C.woodShade), null, 0, 0, 0).add(lathe([[0.34, 0], [0.33, 0.14], [0.22, 0.28], [0, 0.34]], 10, c), null, 0, 0.14, 0).add(bar(0.05, 0.12, C.sun, 5), null, 0, 0.52, 0).add(ball(0.08, 0), C.sun, 0, 0.6, 0),
  // Two that talk.
  communication: (p, c, f) => {
    p.add(board(0.95, 0.6, 0.28, 0.16), c, 0, 0.62, 0).add(poly([[-0.16, 0.05], [0.16, 0.05], [-0.25, -0.3]], 0.24), c, -0.15, 0.32, 0).add(board(0.6, 0.4, 0.24, 0.1), C.page, 0.34, 0.24, 0.2);
    for (const i of [-1, 0, 1]) p.add(dot(0.07, 6), C.page, i * 0.22, 0.66, 0.145);
    for (const y of [0.31, 0.19]) f.flat(0.4, 0.05, C.ink, 0.34, y, 0.325);
  },
  collaboration: (p, c) => void p.add(jigsaw(0.55, [0, 1, 0, 0], 0.2), c, -0.28, 0.32, 0).add(jigsaw(0.55, [0, 0, 0, -1], 0.2), C.teal, 0.36, 0.34, 0.05, 0, 0, -0.12),
  // A joystick and its button.
  interactivecontent: (p, c) => void p.box(0.86, 0.22, 0.62, c, 0, 0.11, 0).box(0.74, 0.05, 0.5, tone(c, 0.75), 0, 0.24, 0).add(bar(0.05, 0.45, C.iron, 5), null, -0.12, 0.46, 0, 0, 0, 0.15).add(ball(0.16), C.red, -0.16, 0.74, 0).add(bar(0.09, 0.08, C.sun, 7), null, 0.24, 0.3, 0.05),
};

const RING = { y: 1.9, r: 1.24, z: -0.65 } as const;

/** The disc that carries a plugin's icon, on the coin's face. */
export function icon(texture: Texture, kit: MaterialKit): Mesh {
  const face = new Mesh(new CircleGeometry(0.86, 24).translate(0, 0, 0.18), kit.textured(texture));
  face.name = 'prop-icon';
  return face;
}

/** Any activity with no model of its own: its icon on a big coin hung in a ring of cut stones, in its purpose's colour. The coin turns; done, a star crowns it. */
export function medal(p: Parts, colour: number, f: Parts, purpose: string): readonly Mover[] {
  const { y, r, z } = RING;
  p.add(stone(2.5, 0.24, 1.25, 1), null, 0, 0.12, z).add(stone(1.7, 0.3, 0.95, 2), null, 0, 0.39, z);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    const key = i % 3 === 0;
    const [w, k] = [Math.PI / 12 - 0.018, key ? 0.24 : 0.19];
    const wedge = poly([[(r - k) * Math.cos(w), (r - k) * Math.sin(-w)], [(r + k) * Math.cos(w), (r + k) * Math.sin(-w)], [(r + k) * Math.cos(w), (r + k) * Math.sin(w)], [(r - k) * Math.cos(w), (r - k) * Math.sin(w)]], key ? 0.5 : 0.42);
    const hex = key ? C.sun : [C.creamShade, C.cream, C.stone][(i * 2) % 3]!;
    p.add(carve(wedge, (_, n) => (n.z > 0.9 ? hex : tone(hex, 0.82))), null, 0, y, z, 0, 0, a);
    if (key) f.add(new OctahedronGeometry(0.12), colour, Math.cos(a) * r, y + Math.sin(a) * r, z + 0.26, 0, 0, a);
  }
  for (const s of [-1, 1]) {
    const [foot, close] = [new Parts(), new Parts()];
    FEET[purpose]?.(foot, colour, close);
    p.append(foot, s * 1.4, 0, 0.1);
    f.append(close, s * 1.4, 0, 0.1);
  }
  return [
    {
      build: () => new Parts()
        // A milled edge, a raised rim, and the pins it turns on.
        .add(bar(0.98, 0.28, colour, 24, 0.98, 0.78).rotateX(Math.PI / 2), null, 0, 0, 0)
        .add(carve(new TorusGeometry(0.94, 0.09, 4, 20), (q) => (Math.hypot(q.x, q.y) > 0.94 ? C.sun : C.brassShade)), null, 0, 0, 0.12)
        .add(new TorusGeometry(0.94, 0.09, 3, 14), C.brassShade, 0, 0, -0.12)
        .add(bar(0.07, 2.16, C.iron, 5), null, 0, 0, 0),
      pose: (o, { near, t }) => void at(o, 0, y, z).rotation.set(0, near * 0.6 * Math.sin(t * 1.8), 0),
      skinned: true,
    },
    prize(goldStar(0.42), 0, y + r - 0.08, -0.3),
  ];
}

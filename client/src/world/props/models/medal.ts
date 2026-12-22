import { CircleGeometry, Mesh, OctahedronGeometry, SphereGeometry, TorusGeometry, type Texture } from 'three';
import { lathe } from '../../landmarks/shapes';
import type { MaterialKit } from '../../material-kit';
import type { Mover } from '../activity-prop';
import { Parts } from '../parts';
import { ball, jigsaw, poly, PropColour as C, rod, roundedPanel } from '../prop-shapes';
import { at, goldStar, prize } from './motion';

/** What a plugin's purpose puts at the foot of its coin, so what you do there still reads. */
const FEET: Readonly<Record<string, (p: Parts, c: number) => void>> = {
  content: (p, c) => void p.box(0.9, 0.24, 0.6, c, 0, 0.12, 0).box(0.8, 0.22, 0.55, C.page, 0.05, 0.35, 0, 0.2),
  assessment: (p, c) => void p.add(lathe([[0.42, 0], [0.4, 0.2], [0, 0.22]], 12, C.cream), null, 0, 0, 0).add(new SphereGeometry(0.32, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2), c, 0, 0.2, 0),
  communication: (p, c) => void p.add(roundedPanel(0.95, 0.6, 0.3, 0.22, 0.04), c, 0, 0.6, 0).add(poly([[-0.16, 0.05], [0.16, 0.05], [-0.25, -0.3]], 0.24), c, -0.15, 0.32, 0),
  collaboration: (p, c) => void p.add(jigsaw(0.55, [0, 1, 0, 0], 0.2), c, -0.28, 0.32, 0).add(jigsaw(0.55, [0, 0, 0, -1], 0.2), C.teal, 0.36, 0.34, 0.05, 0, 0, -0.12),
  interactivecontent: (p, c) => void p.box(0.8, 0.24, 0.6, c, 0, 0.12, 0).add(rod(0.05, 0.5), C.iron, 0, 0.45, 0).add(ball(0.17), C.red, 0, 0.75, 0),
};

/** Any activity with no model of its own: its icon on a big coin in a stone ring, in its purpose's colour. The coin turns; done, a star crowns it. */
export function medal(p: Parts, colour: number, purpose: string, icon: Texture, kit: MaterialKit): readonly Mover[] {
  p.add(lathe([[1.15, 0], [1.1, 0.3], [0.8, 0.42], [0.7, 0.75], [0, 0.78]], 10, C.cream, 0, 0, 0, false), null, 0, 0, -0.65);
  p.add(new TorusGeometry(1.55, 0.2, 6, 22), C.cream, 0, 2.35, -0.65);
  for (let i = 0; i < 4; i++) p.add(new OctahedronGeometry(0.27), C.sun, Math.cos((i * Math.PI) / 2) * 1.55, 2.35 + Math.sin((i * Math.PI) / 2) * 1.55, -0.6);
  for (const s of [-1, 1]) {
    const foot = new Parts();
    FEET[purpose]?.(foot, colour);
    p.append(foot, s * 1.35, 0, 0.05);
  }
  const face = new Mesh(new CircleGeometry(1.12, 28).translate(0, 0, 0.18), kit.textured(icon));
  face.name = 'prop-icon';
  return [
    {
      build: () => new Parts().add(rod(1.2, 0.34, 28), colour, 0, 0, 0, 0, Math.PI / 2).add(new TorusGeometry(1.2, 0.1, 5, 28), C.sun, 0, 0, 0.12),
      pose: (o, { near, t }) => void at(o, 0, 2.35, -0.65).rotation.set(0, near * 0.6 * Math.sin(t * 1.8), 0),
      skin: face,
    },
    prize(goldStar(0.6, 0.24), 0, 4.15, -0.55),
  ];
}

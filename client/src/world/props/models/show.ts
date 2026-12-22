import { BoxGeometry } from 'three';
import { alternate, gore, lathe } from '../../landmarks/shapes';
import type { Mover } from '../activity-prop';
import { Parts } from '../parts';
import { ball, poly, PropColour as C, question, rod, roundedPanel, slab, star } from '../prop-shapes';
import { at, goldStar, hop, pop, prize, size, span } from './motion';
import type { ModelOf } from './index';

/** Show what you know: a quiz show buzzer under a golden question mark. It gets pressed; done, the question is a star. */
export const quiz: ModelOf = (p, c) => {
  p.add(alternate(lathe([[1.5, 0], [1.42, 0.75]], 16, C.cream, 0, 0, 0, false), c, gore(2)), null, 0, 0, -0.55);
  p.add(lathe([[1.42, 0], [1.56, 0.06], [1.56, 0.2], [1.2, 0.28], [0, 0.28]], 16, C.sun), null, 0, 0.72, -0.55);
  for (let i = 0; i < 9; i++) {
    const a = ((i + 0.5) / 9) * Math.PI;
    p.add(ball(0.1, 0), C.page, Math.cos(a) * 1.56, 0.86, -0.55 + Math.sin(a) * 1.56);
  }
  return [
    { build: () => new Parts().add(lathe([[1.08, 0], [1.05, 0.22], [0.82, 0.5], [0.45, 0.66], [0, 0.7]], 16, c), null, 0, 0, 0), pose: (o, { near, t }) => void at(o, 0, 0.98 - near * 0.2 * hop(t, 0.7) ** 8, -0.55) },
    {
      build: () => question(2.5, 0.46).reduce((g, q) => g.add(q, C.sun, 0, 0, 0), new Parts()),
      pose: (o, { near, done, t }) => {
        at(o, 0, 1.78 + near * 0.1 * hop(t, 0.7), -0.55).rotation.y = near * 0.35 * Math.sin(t * 2.2) + done * 5;
        size(o, 1 - span(done, 0.1, 0.5));
      },
    },
    prize(goldStar(1.05, 0.4), 0, 2.95, -0.55),
  ];
};

const RAMP = 0.42;
const LOOP = { r: 0.95, x: 0.52, y: 2.63 } as const;
/** The paper plane's way: up the ramp, once round, and off. */
function flight(k: number): { x: number; y: number; turn: number } {
  if (k <= 0.2) return { x: -0.05 + k * 5 * (LOOP.x + 0.05), y: 2.4 + k * 5 * (LOOP.y - 2.4), turn: RAMP };
  const a = RAMP + Math.min(1, (k - 0.2) / 0.62) * (Math.PI * 2 + 0.45);
  const x = LOOP.x + LOOP.r * (Math.sin(a) - Math.sin(RAMP));
  const y = LOOP.y - LOOP.r * (Math.cos(a) - Math.cos(RAMP));
  const off = Math.max(0, (k - 0.82) / 0.18) * 0.9;
  return { x: x + Math.cos(a) * off, y: y + Math.sin(a) * off, turn: a };
}

/** Send your work off: a paper plane on its launch ramp. It trembles to go; done, it flies a loop and hangs in the sky over its trail. */
export const assign: ModelOf = (p, c) => {
  p.add(new BoxGeometry(3.7, 0.16, 0.7), C.wood, 0, 1.2, -0.6, 0, 0, RAMP);
  for (const s of [-1, 1]) p.add(new BoxGeometry(3.7, 0.24, 0.1), c, 0, 1.33, -0.6 + s * 0.38, 0, 0, RAMP);
  for (const [x, h] of [[-1.2, 0.62], [0.1, 1.2], [1.35, 1.75]] as const) for (const s of [-1, 1]) p.box(0.16, h, 0.16, C.woodShade, x, h / 2, -0.6 + s * 0.3);
  const trail = Array.from({ length: 13 }, (_, i) => 0.12 + i * 0.055);
  return [
    {
      build: () => {
        const nose = [2.0, 0.05, 0] as const;
        const keel = [-1.5, -0.42, 0] as const;
        const g = new Parts();
        for (const s of [-1, 1]) {
          const root = [-1.5, 0.34, s * 0.16] as const;
          g.add(slab([nose, [-1.5, 0.62, s * 1.35], root], 0.07), C.page, 0, 0, 0);
          g.add(slab([nose, root, keel], 0.07), s > 0 ? c : C.creamShade, 0, 0, 0);
        }
        return g;
      },
      pose: (o, { near, done, t }) => {
        const f = flight(done);
        const shake = near * (1 - span(done, 0, 0.05));
        at(o, f.x - shake * 0.16 * (0.5 - 0.5 * Math.cos(t * 2.6)), f.y - shake * 0.07 * (0.5 - 0.5 * Math.cos(t * 2.6)), -0.5 - done * 0.3).rotation.set(0.55, 0, f.turn + shake * 0.02 * Math.sin(t * 17), 'ZXY');
        size(o, 1 - 0.45 * span(done, 0, 0.6));
      },
    },
    ...trail.map((k): Mover => ({
      build: () => new Parts().add(ball(0.13, 0), C.page, 0, 0, 0),
      pose: (o, { done }) => size(at(o, flight(k).x, flight(k).y, -0.72), span(done, k + 0.12, k + 0.25)),
    })),
  ];
};

/** Give your classmates stars: a painting on its easel and three score paddles that go up. Done, it wears a rosette. */
export const workshop: ModelOf = (p, c) => {
  for (const s of [-1, 1]) p.add(new BoxGeometry(0.16, 4.1, 0.16), C.woodShade, s * 0.72, 1.95, -0.95, 0, -0.08, s * 0.16);
  p.add(new BoxGeometry(0.16, 3.6, 0.16), C.woodShade, 0, 1.7, -1.5, 0, 0.16);
  p.add(roundedPanel(2.7, 2.1, 0.16, 0.08), C.wood, 0, 2.95, -0.85, 0, -0.06);
  p.add(roundedPanel(2.4, 1.8, 0.08, 0.04), C.sky, 0, 2.95, -0.75, 0, -0.06);
  p.add(poly([[-1.18, 0], [1.18, 0], [1.18, 0.62], [0.3, 0.46], [-0.4, 0.72], [-1.18, 0.5]], 0.05), C.green, 0, 2.07, -0.7, 0, -0.06);
  p.add(poly([[-0.3, 0], [0.3, 0], [0.3, 0.42], [0, 0.74], [-0.3, 0.42]], 0.05), C.red, -0.42, 2.36, -0.65, 0, -0.06);
  p.add(rod(0.26, 0.05, 12), C.sun, 0.72, 3.4, -0.7, 0, Math.PI / 2 - 0.06);
  p.add(roundedPanel(3.5, 0.95, 0.5, 0.1), c, 0, 0.5, 0.0);
  p.add(roundedPanel(3.6, 0.16, 0.62, 0.06), C.cream, 0, 1.0, 0.0);
  return [
    ...([[-1.25, C.coral], [0, C.teal], [1.25, C.purple]] as const).map(([x, k], i): Mover => ({
      build: () => new Parts().add(rod(0.09, 1.1), C.woodShade, 0, -0.75, -0.02).add(rod(0.56, 0.14, 16), k, 0, 0, 0, 0, Math.PI / 2).add(star(0.38, 0.1), C.sun, 0, 0, 0.1),
      pose: (o, { near, done, t }) => void at(o, x, 1.42 + 0.42 * Math.max(pop(span(done, i * 0.2, i * 0.2 + 0.4)), near * Math.max(0, Math.sin(t * 2.4 - i * 1.1))) * (i === 1 ? 0.45 : 1), -0.12).rotation.set(0, 0, -x * 0.12),
    })),
    prize(() => new Parts().add(poly([[-0.22, 0], [0.22, 0], [0.3, -0.75], [0, -0.55], [-0.3, -0.75]], 0.05), C.blue, 0, 0, -0.05).add(star(0.44, 0.08, 10, 0.8), C.blue, 0, 0, 0).add(rod(0.26, 0.12, 12), C.sun, 0, 0, 0.05, 0, Math.PI / 2), 1.2, 3.85, -0.6),
  ];
};

import { BoxGeometry, ConeGeometry, CylinderGeometry, DodecahedronGeometry, OctahedronGeometry, Shape, TorusGeometry, type BufferGeometry } from 'three';
import { lathe } from '../../landmarks/shapes';
import type { Mover } from '../activity-prop';
import { Parts } from '../parts';
import { arrow, ball, heart, jigsaw, letter, poly, PropColour as C, rod, roundedPanel, solid, star } from '../prop-shapes';
import { at, goldStar, hop, pop, prize, size, span, tickBadge } from './motion';
import type { ModelOf } from './index';

/** A speech bubble w x h round the origin, its tail on the side `tail` (-1 left, 1 right). */
function bubble(w: number, h: number, tail: number, colour: number, dots: number | null): Parts {
  const g = new Parts().add(roundedPanel(w, h, 0.36, h * 0.38, 0.05), colour, 0, 0, 0);
  g.add(poly([[-0.26, 0.1], [0.26, 0.1], [tail * 0.42, -0.5]], 0.3), colour, tail * w * 0.2, -h / 2, 0);
  if (dots !== null) for (const i of [-1, 0, 1]) g.add(ball(0.13), dots, i * w * 0.24, 0, 0.17);
  return g;
}

/** Talk together: speech bubbles rising from a campfire. They bob in turn; done, one with a heart joins them. */
export const forum: ModelOf = (p, c) => {
  for (const [x, z, yaw] of [[-1.35, -0.3, 1.2], [1.35, -0.3, -1.2]] as const) {
    p.add(rod(0.26, 1.35, 9).rotateZ(Math.PI / 2), C.woodShade, x, 0.26, z, yaw);
    for (const s of [-1, 1]) p.add(rod(0.2, 0.04, 9).rotateZ(Math.PI / 2), C.peach, x + Math.cos(yaw) * s * 0.68, 0.26, z - Math.sin(yaw) * s * 0.68, yaw);
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    p.add(new DodecahedronGeometry(0.2, 0), C.rock, Math.cos(a) * 0.66, 0.12, -0.55 + Math.sin(a) * 0.66);
  }
  const talk = (x: number, y: number, z: number, phase: number, build: () => Parts): Mover => ({ build, pose: (o, { near, t }) => void at(o, x, y + near * 0.16 * Math.sin(t * 2.6 + phase), z) });
  return [
    { build: () => ([[0, 1.15, 0.42, C.red, 0], [0.16, 0.85, 0.3, C.orange, 0.2], [-0.16, 0.7, 0.26, C.sun, 0.22]] as const).reduce((g, [x, h, r, k, z]) => g.add(new ConeGeometry(r, h, 7), k, x, h / 2, z), new Parts()), pose: (o, { near, t }) => void at(o, 0, 0.1, -0.55).scale.set(1, 1 + near * 0.16 * Math.sin(t * 7), 1) },
    talk(-0.62, 2.1, -0.6, 0, () => bubble(1.95, 1.2, 1, c, C.page)),
    talk(0.55, 3.35, -0.9, 2.2, () => bubble(2.1, 1.25, -1, C.page, c)),
    { build: () => bubble(1.15, 1.0, -1, C.red, null).add(heart(0.62, 0.12), C.page, 0, 0, 0.2), pose: (o, { done }) => size(at(o, 1.15, 1.95, -0.25), pop(span(done, 0.2, 0.9))) },
  ];
};

/** Build one thing together: a jigsaw wall. Its last piece tries to fit; done, it is in. */
export const wiki: ModelOf = (p, c) => {
  const a = 1.65;
  const [x0, x1, y0, y1] = [-a / 2, a / 2, 0.25 + a / 2, 0.25 + a * 1.5];
  p.add(jigsaw(a, [1, 1, 0, 0], 0.34), C.green, x0, y0, -0.7);
  p.add(jigsaw(a, [-1, 0, 0, -1], 0.34), C.blue, x1, y0, -0.7);
  p.add(jigsaw(a, [0, -1, -1, 0], 0.34), C.sun, x0, y1, -0.7);
  p.add(roundedPanel(3.6, 0.28, 0.8, 0.06), C.cream, 0, 0.14, -0.7);
  return [
    {
      build: () => new Parts().add(jigsaw(a, [0, 0, 1, 1], 0.34), c, 0, 0, 0),
      pose: (o, { near, done, t }) => {
        const out = 1 - Math.max(span(done, 0, 0.6), near * 0.55 * (0.5 - 0.5 * Math.cos(t * 2.2)));
        at(o, x1 + out * 0.42, y1 + out * 0.66, -0.7 + out * 0.1).rotation.z = -out * 0.3;
      },
    },
    prize(goldStar(0.6, 0.12), 0, 2.0, -0.42),
  ];
};

/** Words and what they mean: letter blocks. The top one turns over; done, it shows a star. */
export const glossary: ModelOf = (p, c) => {
  const s = 1.5;
  const block = (ch: 'A' | 'B' | 'C', k: number): Parts => new Parts().add(roundedPanel(s, s, s, 0.12, 0.08), k, 0, 0, 0).add(roundedPanel(s * 0.84, s * 0.84, 0.08, 0.1), C.page, 0, 0, s * 0.5).add(letter(ch, 0.92, 0.12), k, 0, 0, s * 0.55);
  for (const [ch, x, yaw, k] of [['A', -0.82, 0.14, c], ['B', 0.82, -0.1, C.teal]] as const) p.append(new Parts().add(block(ch, k).mesh('', null!).geometry.rotateY(yaw), null, 0, 0, 0), x, s / 2, -0.7);
  return [{
    build: () => block('C', C.coral).add(roundedPanel(s * 0.84, s * 0.84, 0.08, 0.1), C.page, 0, 0, -s * 0.5).add(star(0.56, 0.12), C.sun, 0, 0, -s * 0.55),
    pose: (o, { near, done, t }) => {
      const k = (t * 0.45) % 1;
      const turn = near * (1 - done) * span(k, 0.1, 0.6);
      at(o, 0.02, s * 1.5 + 0.45 * (Math.sin(span(k, 0.1, 0.6) * Math.PI) * near * (1 - done) + Math.sin(span(done, 0, 1) * Math.PI)), -0.7).rotation.y = 0.06 + turn * Math.PI * 2 + span(done, 0, 1) * Math.PI;
    },
  }];
};

/** A collection everyone adds to: a museum shelf, one place still empty. Its last piece hops in front; done, it is in. */
export const data: ModelOf = (p, c) => {
  const a = 1.05;
  p.box(3 * a + 0.2, 3 * a + 0.2, 0.12, 0x7a5a9c, 0, 0.3 + 1.5 * a, -1.05);
  for (let i = 0; i <= 3; i++) p.box(3 * a + 0.3, 0.14, 0.8, C.wood, 0, 0.25 + i * a, -0.7).box(0.14, 3 * a, 0.8, C.wood, (i - 1.5) * a, 0.28 + 1.5 * a, -0.7);
  p.add(poly([[-1.9, 0], [1.9, 0], [0, 0.8]], 0.95), c, 0, 0.32 + 3 * a, -0.7);
  const put = (g: BufferGeometry, k: number, i: number, j: number, roll = 0): void => void p.add(g, k, (i - 1) * a, 0.3 + (j + 0.45) * a, -0.5, 0, 0, roll);
  put(new OctahedronGeometry(0.34), 0x4fd6e0, 0, 2);
  put(ball(0.33), C.green, 1, 2);
  put(new ConeGeometry(0.32, 0.62, 7), C.red, 2, 2);
  put(new TorusGeometry(0.24, 0.1, 6, 12), C.pink, 0, 1);
  put(heart(0.6, 0.24), C.coral, 2, 1);
  put(new BoxGeometry(0.46, 0.46, 0.4), C.orange, 0, 0, 0.3);
  put(new DodecahedronGeometry(0.33, 0), C.purple, 1, 0);
  put(new CylinderGeometry(0.16, 0.34, 0.62, 6), C.blue, 2, 0);
  return [{
    build: () => new Parts().add(star(0.42, 0.24), C.sun, 0, 0, 0),
    pose: (o, { near, done, t }) => {
      const k = span(done, 0, 0.8);
      at(o, 1.5 * (1 - k), 0.62 + k * 1.2 + Math.sin(k * Math.PI) * 0.7 + near * (1 - k) * 0.35 * hop(t, 1), 0.45 - k * 0.95).rotation.y = near * (1 - k) * Math.sin(t * 2) * 0.6;
      size(o, 1.25 - 0.25 * k);
    },
  }];
};

/** Pick one way: three arrows on one post. They sway in turn; done, your pick is ticked. */
export const choice: ModelOf = (p, c) => {
  p.add(new CylinderGeometry(0.17, 0.24, 4.0, 10), C.woodShade, 0, 2.0, -0.65).add(ball(0.28), C.sun, 0, 4.1, -0.65);
  for (let i = 0; i < 5; i++) p.add(new DodecahedronGeometry(0.24, 0), C.rock, Math.cos(i * 1.26) * 0.42, 0.1, -0.6 + Math.sin(i * 1.26) * 0.42);
  const arrows = ([[3.35, C.red, 1, 0.08], [2.4, C.teal, -1, -0.05], [1.45, c, 1, -0.06]] as const).map(([y, k, s, roll], i): Mover => ({
    build: () => new Parts().add(arrow(2.2, 1.05, 0.26), k, -0.35, 0, 0).add(ball(0.1), C.page, 0, 0, 0.16),
    pose: (o, { near, t }) => void at(o, 0, y, -0.42).rotation.set(0, (s > 0 ? 0 : Math.PI) + near * 0.28 * Math.max(0, Math.sin(t * 2.4 - i * 1.3)), roll),
  }));
  return [...arrows, prize(tickBadge(0.62), 0.5, 4.0, -0.3)];
};

/** Say how it was: three faces to press. They nod in turn; done, a heart thanks you. */
export const feedback: ModelOf = (p, c) => {
  p.add(roundedPanel(3.6, 0.42, 1.0, 0.1), C.cream, 0, 0.21, -0.65).box(3.3, 0.1, 0.8, c, 0, 0.44, -0.65);
  const faces = ([[-1.18, 1.6, C.red, -1], [0, 2.15, C.sun, 0], [1.18, 2.7, C.green, 1]] as const).map(([x, y, k, mood], i): Mover => {
    p.add(rod(0.12, y - 0.3), C.woodShade, x, y / 2, -0.7);
    return {
      build: () => {
        const g = new Parts().add(rod(0.74, 0.3, 20), k, 0, 0, 0, 0, Math.PI / 2);
        for (const s of [-1, 1]) g.add(ball(0.1), C.dark, s * 0.24, 0.18, 0.16);
        return mood === 0 ? g.box(0.56, 0.1, 0.08, C.dark, 0, -0.24, 0.16) : g.add(new TorusGeometry(0.33, 0.055, 5, 10, Math.PI * 0.8), C.dark, 0, mood > 0 ? -0.04 : -0.48, 0.16, 0, 0, mood > 0 ? Math.PI * 1.1 : Math.PI * 0.1);
      },
      pose: (o, { near, t }) => {
        const k2 = near * Math.max(0, Math.sin(t * 2.4 - i * 1.2)) ** 2;
        at(o, x, y - k2 * 0.12, -0.6 + k2 * 0.1).rotation.x = k2 * 0.22;
      },
    };
  });
  return [...faces, prize(() => new Parts().add(heart(1.0, 0.24), C.pink, 0, 0, 0), -0.75, 3.35, -0.6)];
};

/** Meet live: a wall of faces under a dish. The dish looks round and a hand goes up; done, a tick on the wall. */
export const bigbluebuttonbn: ModelOf = (p) => {
  for (const s of [-1, 1]) p.box(0.2, 1.0, 0.3, C.woodShade, s * 1.1, 0.5, -0.7);
  p.add(roundedPanel(3.4, 2.4, 0.26, 0.16), C.dark, 0, 1.95, -0.7);
  for (const [x, y, bg, skin] of [[-0.78, 2.47, C.blue, C.page], [0.78, 2.47, C.sun, 0x8a5636], [-0.78, 1.42, C.green, 0xffe0c2], [0.78, 1.42, C.pink, 0x6b3f2a]] as const) {
    p.add(roundedPanel(1.42, 0.94, 0.08, 0.1), bg, x, y, -0.53);
    const b = new Shape();
    b.absarc(0, 0, 0.34, 0, Math.PI, false);
    p.add(rod(0.19, 0.08, 10), skin, x, y + 0.17, -0.46, 0, Math.PI / 2).add(solid(b, 0.08, 6), skin, x, y - 0.33, -0.46);
  }
  p.add(rod(0.08, 0.7), C.iron, -0.7, 3.4, -0.75);
  p.add(roundedPanel(1.1, 0.48, 0.2, 0.2), C.red, 0.95, 3.42, -0.7).box(0.5, 0.1, 0.06, C.page, 1.08, 3.42, -0.58);
  return [
    { build: () => new Parts().add(ball(0.12), C.page, 0, 0, 0), pose: (o, { near, t }) => size(at(o, 0.64, 3.42, -0.58), 1 + near * 0.4 * Math.sin(t * 5)) },
    {
      build: () => new Parts().add(lathe([[0, 0], [0.45, 0.07], [0.82, 0.3], [0.86, 0.36], [0.78, 0.36], [0.42, 0.15], [0, 0.09]], 14, C.page).rotateX(Math.PI / 2), null, 0, 0, 0)
        .add(rod(0.04, 0.6), C.iron, 0, 0, 0.35, 0, Math.PI / 2).add(ball(0.12), C.red, 0, 0, 0.68),
      pose: (o, { near, t }) => void at(o, -0.7, 3.95, -0.8).rotation.set(-0.35, 0.35 + near * 0.7 * Math.sin(t * 1.3), 0, 'YXZ'),
    },
    { build: () => new Parts().add(roundedPanel(0.16, 0.42, 0.08, 0.07, 0.02), 0xffe0c2, 0, 0.2, 0), pose: (o, { near, t }) => void at(o, -0.36, 1.12 + near * 0.2, -0.44).rotation.set(0, 0, near * 0.4 * Math.sin(t * 6)) },
    prize(tickBadge(0.5), 1.5, 1.0, -0.35),
  ];
};

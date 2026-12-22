import { BoxGeometry, CylinderGeometry } from 'three';
import { lathe } from '../../landmarks/shapes';
import type { Mover } from '../activity-prop';
import { Parts } from '../parts';
import { ball, poly, PropColour as C, rod, roundedPanel, star, tube } from '../prop-shapes';
import { at, goldStar, hop, pop, prize, size, span } from './motion';
import type { ModelOf } from './index';

const STEPS = 10;
/** The top of stair `i` round the tower. */
const stair = (i: number): { a: number; x: number; y: number; z: number } => {
  const a = -Math.PI * 0.15 + i * 0.74;
  return { a, x: Math.cos(a) * 1.05, y: 0.34 + i * 0.3, z: -0.55 + Math.sin(a) * 1.05 };
};
/** Climb it step by step: stairs winding up a tower. A ball hops up them; done, it is at the top and the flag flies. */
export const lesson: ModelOf = (p, c) => {
  p.add(rod(0.42, 3.05, 10), C.cream, 0, 1.52, -0.55);
  for (let i = 0; i < STEPS; i++) {
    const s = stair(i);
    p.add(roundedPanel(0.8, 0.3, 1.25, 0.05, 0.02), i % 2 ? C.page : c, Math.cos(s.a) * 0.95, s.y - 0.15, -0.55 + Math.sin(s.a) * 0.95, -s.a + Math.PI / 2);
  }
  p.add(lathe([[0.62, 0], [0.8, 0.1], [0.8, 0.24], [0, 0.26]], 12, C.sun), null, 0, 3.02, -0.55);
  p.add(rod(0.07, 1.5), C.woodShade, 0, 3.95, -0.55).add(ball(0.14), C.sun, 0, 4.72, -0.55);
  return [
    { build: () => new Parts().add(poly([[0, 0], [1.25, -0.4], [0, -0.8]], 0.08), C.red, 0, 0, 0), pose: (o, { near, done, t }) => void at(o, 0.05, 4.18 + span(done, 0.6, 1) * 0.42, -0.55).rotation.set(0, near * 0.35 * Math.sin(t * 3.5), 0) },
    {
      build: () => new Parts().add(ball(0.24, 2), C.sun, 0, 0, 0),
      pose: (o, { near, done, t }) => {
        const up = Math.max(done * STEPS, near * (1 - done) * ((t * 1.4) % STEPS));
        const i = Math.min(STEPS - 1, Math.floor(up));
        const [from, to] = [stair(i), i + 1 < STEPS ? stair(i + 1) : { x: 0.45, y: 3.28, z: -0.25 }];
        const u = up - i;
        at(o, from.x + (to.x - from.x) * u, from.y + (to.y - from.y) * u + 0.24 + 0.35 * Math.sin(Math.min(1, u) * Math.PI), from.z + (to.z - from.z) * u);
      },
    },
  ];
};

/** Play it: an arcade machine. Its stick and invaders move; done, the screen shows a star. */
export const h5pactivity: ModelOf = (p, c) => {
  const side = [[0.75, 0], [0.75, 1.15], [0.95, 1.35], [0.9, 1.5], [0.35, 1.75], [0.12, 2.75], [0.55, 2.9], [0.55, 3.5], [-0.75, 3.5], [-0.75, 0]] as const;
  p.add(poly(side, 1.7), C.screen, 0, 0, -0.65, -Math.PI / 2);
  for (const s of [-1, 1]) p.add(poly(side.map(([x, y]) => [x * 1.06, y * 1.015] as const), 0.14), c, s * 0.92, 0, -0.65, -Math.PI / 2);
  p.add(roundedPanel(1.6, 0.5, 0.08, 0.08), C.sun, 0, 3.2, -0.08).add(star(0.2, 0.08), c, 0, 3.2, -0.02);
  p.add(new BoxGeometry(1.45, 0.95, 0.06), 0x7ff0d8, 0, 2.27, -0.37, 0, -0.23);
  p.add(roundedPanel(0.9, 0.6, 0.06, 0.06), C.dark, 0, 0.6, 0.12).box(0.1, 0.32, 0.05, C.sun, 0, 0.62, 0.17);
  for (const [i, k] of [C.sun, C.green, C.red].entries()) p.add(rod(0.12, 0.12, 10), k, 0.12 + i * 0.29, 1.68, 0.06, 0, 0.42);
  return [
    { build: () => new Parts().add(rod(0.05, 0.42), C.iron, 0, 0.2, 0).add(ball(0.19), C.red, 0, 0.46, 0), pose: (o, { near, t }) => void at(o, -0.42, 1.66, 0.05).rotation.set(0.25, 0, near * 0.45 * Math.sin(t * 3.1)) },
    {
      build: () => [[-0.3, 0.24], [0.3, 0.24], [-0.3, 0], [0, 0.12], [0.3, 0], [0, -0.12], [-0.45, -0.24], [0.45, -0.24]].reduce((g, [x, y]) => g.box(0.17, 0.15, 0.07, c, x!, y!, 0), new Parts()),
      pose: (o, { near, done, t }) => {
        at(o, near * 0.12 * Math.sign(Math.sin(t * 5)), 2.29, -0.33).rotation.set(-0.23, 0, 0);
        size(o, 1 - span(done, 0, 0.4));
      },
    },
    prize(goldStar(0.42, 0.1), 0, 2.27, -0.3, -0.23),
  ];
};

const LEAN = 0.72;
/** A spot (u across, v up the board, h off it) of the leaning board. */
const onBoard = (u: number, v: number, h: number): [number, number, number] => [u, 1.62 + v * Math.sin(LEAN) + h * Math.cos(LEAN), -0.62 - v * Math.cos(LEAN) + h * Math.sin(LEAN)];
/** The track from start to crown, in squares. */
const TRACK: readonly (readonly [number, number])[] = [[-1.2, -0.95], [-0.6, -0.95], [0, -0.95], [0.6, -0.95], [1.2, -0.95], [1.2, -0.35], [0.6, -0.35 + 0.05], [0, -0.3], [-0.6, -0.3], [-1.2, -0.3], [-1.2, 0.35], [-0.6, 0.35], [0, 0.35], [0.6, 0.35], [1.15, 0.65]];
/** A whole lesson in one box, played from start to end: a board game. Its die rolls; done, the pawn stands on the crown. */
export const scorm: ModelOf = (p, c) => {
  const tilt = LEAN - Math.PI / 2;
  p.add(roundedPanel(3.5, 2.75, 0.2, 0.14), c, ...onBoard(0, -0.05, -0.12), 0, tilt);
  p.add(roundedPanel(3.2, 2.45, 0.08, 0.08), C.page, ...onBoard(0, -0.05, 0), 0, tilt);
  for (const s of [-1, 1]) p.add(new BoxGeometry(0.2, 2.1, 0.2), C.woodShade, s * 1.2, 1.0, -1.62);
  const hues = [C.red, C.sun, C.green, C.sky, C.orange, C.purple];
  TRACK.forEach(([u, v], i) => {
    if (i < TRACK.length - 1) p.add(new BoxGeometry(0.52, 0.5, 0.08), hues[i % 6]!, ...onBoard(u, v, 0.07), 0, tilt);
  });
  const [cu, cv] = TRACK[TRACK.length - 1]!;
  p.add(poly([[-0.42, -0.28], [0.42, -0.28], [0.5, 0.32], [0.2, 0.05], [0, 0.42], [-0.2, 0.05], [-0.5, 0.32]], 0.12), C.sun, ...onBoard(cu, cv, 0.09), 0, tilt);
  return [
    {
      build: () => new Parts().add(lathe([[0.32, 0], [0.3, 0.12], [0.14, 0.24], [0.1, 0.52], [0, 0.54]], 12, C.blue), null, 0, 0, 0).add(ball(0.23, 2), C.blue, 0, 0.66, 0),
      pose: (o, { near, done, t }) => {
        const u = done * (TRACK.length - 1);
        const i = Math.min(TRACK.length - 2, Math.floor(u));
        const k = u - i;
        const [a, b] = [TRACK[i]!, TRACK[i + 1]!];
        at(o, ...onBoard(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, 0.1 + 0.3 * Math.sin(k * Math.PI) + near * (1 - done) * 0.18 * hop(t, 1.1))).rotation.x = 0.35;
      },
    },
    {
      build: () => {
        const g = new Parts().add(roundedPanel(0.86, 0.86, 0.86, 0.14, 0.08), C.page, 0, 0, 0);
        for (const [x, y] of [[-0.22, 0.22], [0.22, 0.22], [0, 0], [-0.22, -0.22], [0.22, -0.22]] as const) g.add(rod(0.09, 0.04, 8), C.dark, x, y, 0.43, 0, Math.PI / 2);
        for (const [x, z] of [[-0.2, -0.2], [0.2, 0.2]] as const) g.add(rod(0.09, 0.04, 8), C.dark, x, 0.43, z);
        for (const s of [-1, 1]) g.add(rod(0.11, 0.04, 8), C.red, s * 0.43, 0, 0, 0, 0, Math.PI / 2);
        return g;
      },
      pose: (o, { near, t }) => {
        const turn = near === 0 ? 0 : Math.floor(t * 0.7) + span((t * 0.7) % 1, 0, 0.55);
        at(o, 1.3, 0.46 + near * 0.6 * Math.sin(Math.min(1, ((t * 0.7) % 1) / 0.55) * Math.PI), 0.55).rotation.set((turn * Math.PI) / 2, -0.35, 0);
      },
    },
  ];
};

/** Pages that follow each other: a toy train carrying 1, 2, 3. It puffs to and fro; done, the signal is green. */
export const imscp: ModelOf = (p, c) => {
  for (const z of [-0.95, -0.25]) p.box(3.9, 0.1, 0.1, C.iron, 0, 0.2, z);
  for (let i = 0; i < 7; i++) p.box(0.24, 0.12, 1.15, C.woodShade, -1.68 + i * 0.56, 0.1, -0.6);
  p.add(rod(0.08, 3.4), C.iron, 1.78, 1.7, -1.3).add(ball(0.2), C.sun, 1.78, 3.5, -1.3);
  const wheel = (g: Parts, x: number, r: number): Parts => {
    for (const s of [-1, 1]) g.add(rod(r, 0.12, 10), C.dark, x, r + 0.24, -0.6 + s * 0.42, 0, Math.PI / 2);
    return g.add(rod(r * 0.45, 0.16, 6), C.sun, x, r + 0.24, -0.18, 0, Math.PI / 2);
  };
  const ride = (near: number, done: number, t: number): number => near * (1 - done) * 0.13 * Math.sin(t * 1.6);
  const digit: readonly (readonly (readonly [number, number, number, number])[])[] = [
    [[0, 0, 0.14, 0.66], [-0.1, 0.24, 0.12, 0.14]],
    [[0, 0.27, 0.42, 0.13], [0.15, 0.13, 0.13, 0.3], [0, 0, 0.42, 0.13], [-0.15, -0.13, 0.13, 0.3], [0, -0.27, 0.42, 0.13]],
    [[0, 0.27, 0.42, 0.13], [0.15, 0, 0.13, 0.66], [0.02, 0, 0.34, 0.13], [0, -0.27, 0.42, 0.13]],
  ];
  return [
    {
      build: () => {
        const g = new Parts();
        g.box(1.25, 0.2, 0.8, C.dark, 1.05, 0.62, -0.6);
        g.add(new CylinderGeometry(0.38, 0.38, 0.95, 12), c, 1.25, 1.1, -0.6, 0, 0, Math.PI / 2);
        g.add(rod(0.4, 0.1, 12), C.sun, 1.72, 1.1, -0.6, 0, 0, Math.PI / 2);
        g.add(new CylinderGeometry(0.24, 0.13, 0.55, 10), C.dark, 1.45, 1.7, -0.6).add(ball(0.17), C.sun, 1.05, 1.52, -0.6);
        g.box(0.6, 1.25, 0.86, c, 0.62, 1.3, -0.6).add(roundedPanel(0.84, 1.05, 0.14, 0.05), C.red, 0.62, 1.98, -0.6, 0, Math.PI / 2).box(0.36, 0.42, 0.9, C.glass, 0.62, 1.5, -0.6);
        wheel(wheel(g, 0.72, 0.3), 1.42, 0.3);
        for (const [i, x] of [-0.12, -0.92, -1.72].entries()) {
          g.box(0.72, 0.36, 0.8, [C.teal, C.coral, C.blue][i]!, x, 0.72, -0.6).box(0.2, 0.08, 0.12, C.iron, x + 0.42, 0.62, -0.6);
          wheel(g, x, 0.22);
          g.add(roundedPanel(0.74, 1.15, 0.1, 0.06, 0.02), C.page, x, 1.48, -0.6);
          for (const [dx, dy, w, h] of digit[2 - i]!) g.box(w, h, 0.05, C.dark, x + dx, 1.5 + dy, -0.53);
        }
        return g;
      },
      pose: (o, { near, done, t }) => void at(o, 0.05 + ride(near, done, t), 0, 0),
    },
    ...[0, 1, 2].map((i): Mover => ({
      build: () => new Parts().add(ball(0.24 + i * 0.07), C.page, 0, 0, 0),
      pose: (o, { near, t }) => {
        const k = near === 0 ? i / 3 : (t * 0.5 + i / 3) % 1;
        size(at(o, 1.5 - k * 0.6, 2.15 + k * 1.15, -0.6), near === 0 ? 1 : Math.sin(Math.min(1, k * 1.15 + 0.12) * Math.PI) ** 0.5);
      },
    })),
    { build: () => new Parts().add(roundedPanel(1.05, 0.26, 0.1, 0.06), C.red, -0.45, 0, 0), pose: (o, { done }) => void size(at(o, 1.78, 3.05, -1.18), 1 - span(done, 0.2, 0.5)) },
    { build: () => new Parts().add(roundedPanel(1.05, 0.26, 0.1, 0.06), C.green, -0.45, 0, 0), pose: (o, { done }) => {
      at(o, 1.78, 3.05, -1.18).rotation.z = -0.7;
      size(o, pop(span(done, 0.4, 0.9)));
    } },
  ];
};

/** Plug in a machine from outside: a giant plug at its socket. It noses in; done, it is in and the spark is lit. */
export const lti: ModelOf = (p, c) => {
  p.box(0.95, 2.0, 1.1, C.cream, 1.2, 1.0, -0.65).add(roundedPanel(1.25, 1.25, 1.35, 0.2), c, 1.15, 2.15, -0.65);
  for (const s of [-1, 1]) p.box(0.1, 0.18, 0.3, C.dark, 0.5, 2.15 + s * 0.24, -0.65);
  p.add(tube([[-1.35, 2.15, -0.65], [-1.7, 2.0, -0.65], [-1.78, 1.3, -0.55], [-1.4, 0.6, -0.3], [-1.6, 0.14, 0], [-0.9, 0.12, 0.3]], 0.13, 24, 7), C.dark, 0, 0, 0);
  const bolt = (k: number) => (): Parts => new Parts().add(poly([[0.05, 0.75], [-0.35, -0.05], [-0.03, -0.05], [-0.12, -0.7], [0.36, 0.15], [0.03, 0.15], [0.3, 0.75]], 0.24), k, 0, 0, 0);
  return [
    {
      build: () => {
        const g = new Parts().add(new CylinderGeometry(0.62, 0.42, 1.0, 12), C.dark, 0, 0, 0, 0, 0, -Math.PI / 2).add(rod(0.68, 0.18, 12), c, 0.47, 0, 0, 0, 0, Math.PI / 2).add(rod(0.16, 0.8, 7), C.dark, -0.75, 0, 0, 0, 0, Math.PI / 2);
        for (const s of [-1, 1]) g.box(0.55, 0.14, 0.24, C.sun, 0.78, s * 0.24, 0);
        return g;
      },
      pose: (o, { near, done, t }) => void at(o, -0.78 + 0.62 * Math.max(span(done, 0, 0.4), near * 0.45 * (0.5 - 0.5 * Math.cos(t * 2.8))), 2.15, -0.65),
    },
    { build: bolt(C.rock), pose: (o, { done }) => size(at(o, 1.15, 3.35, -0.65), 0.8 * (1 - span(done, 0.35, 0.5))) },
    { build: bolt(C.sun), pose: (o, { done }) => size(at(o, 1.15, 3.6, -0.65), 1.15 * pop(span(done, 0.4, 0.9))) },
  ];
};

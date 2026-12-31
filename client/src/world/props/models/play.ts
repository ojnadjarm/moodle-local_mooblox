import { BoxGeometry, CylinderGeometry, OctahedronGeometry } from 'three';
import { lathe } from '../../landmarks/shapes';
import type { Mover } from '../activity-prop';
import { bar, board, carve, dot, faces, nails, plank, pole, rope, stone, tone, type P3 } from '../craft';
import { Parts } from '../parts';
import { ball, poly, PropColour as C, roundedPanel, star, tube } from '../prop-shapes';
import { at, goldStar, hop, pop, prize, size, span } from './motion';
import type { ModelOf } from './index';

const STEPS = 10;
const TOWER = { r: 0.52, h: 2.38, z: -0.55 } as const;
/** The top of stair `i` round the tower. */
const stair = (i: number): { a: number; x: number; y: number; z: number } => {
  const a = -Math.PI * 0.15 + i * 0.74;
  return { a, x: Math.cos(a) * 1.05, y: 0.32 + i * 0.222, z: TOWER.z + Math.sin(a) * 1.05 };
};
/** Climb it step by step: stairs winding up a tower. A ball hops up them; done, it is at the top and the flag flies. */
export const lesson: ModelOf = (p, c, f) => {
  const { r, h, z: Z } = TOWER;
  // Courses of cut stone, each laid over the joints of the one below.
  const COURSES = 6;
  for (let i = 0; i < COURSES; i++) {
    const g = new CylinderGeometry(r, r + 0.02, h / COURSES, 9, 1, true).rotateY(i % 2 ? Math.PI / 9 : 0);
    p.add(carve(g, (_, n) => [C.cream, C.creamShade, C.stone][(Math.floor((Math.atan2(n.z, n.x) / Math.PI) * 4.5 + 9) * 2 + i) % 3]!), null, 0, (h * (i + 0.5)) / COURSES, Z);
  }
  // The crown it ends in: a brass gutter and battlements.
  p.add(lathe([[r, 0], [r + 0.2, 0.12], [r + 0.2, 0.24], [0, 0.24]], 9, C.sun, 0, 0, 0, false), null, 0, h - 0.02, Z);
  for (let i = 0; i < 6; i++) p.add(stone(0.3, 0.24, 0.16, i, 1), null, Math.sin((i * Math.PI) / 3) * 0.63, h + 0.33, Z + Math.cos((i * Math.PI) / 3) * 0.63, (i * Math.PI) / 3);
  // Wedge steps, their noses pale, let into the wall.
  for (let i = 0; i < STEPS; i++) {
    const s = stair(i);
    const k = i % 2 ? C.page : c;
    const wedge = poly([[r - 0.08, -0.2], [1.42, -0.6], [1.54, 0], [1.42, 0.6], [r - 0.08, 0.2]], 0.24).rotateX(Math.PI / 2);
    p.add(carve(wedge, (_, n) => (n.y > 0.5 ? k : tone(k, n.y < -0.5 ? 0.55 : 0.74))), null, 0, s.y - 0.12, Z, -s.a);
  }
  // Lit windows on the side you see, and a rope rail on its posts.
  for (const [a, y] of [[1.9, 2.05], [1.15, 1.5]] as const) {
    const [x, z] = [Math.cos(a), Math.sin(a)];
    p.add(poly([[-0.13, -0.2], [0.13, -0.2], [0.13, 0.12], [0, 0.26], [-0.13, 0.12]], 0.06), C.woodShade, x * r, y, Z + z * r, Math.PI / 2 - a);
    p.add(poly([[-0.08, -0.15], [0.08, -0.15], [0.08, 0.1], [0, 0.18], [-0.08, 0.1]], 0.06), C.lamp, x * (r + 0.02), y, Z + z * (r + 0.02), Math.PI / 2 - a);
  }
  const post = (i: number): P3 => [Math.cos(stair(i).a) * 1.42, stair(i).y + 0.42, Z + Math.sin(stair(i).a) * 1.42];
  for (let i = 0; i < STEPS; i += 1.5) p.add(pole(0.045, 0.46, 5), null, post(i)[0], post(i)[1] - 0.2, post(i)[2]);
  f.add(rope(Array.from({ length: 13 }, (_, k) => [post(k * 0.75)[0], post(k * 0.75)[1] - (k % 2 ? 0.1 : 0.02), post(k * 0.75)[2]] as const), 0.025, 26), C.rope, 0, 0, 0);
  p.add(pole(0.055, 0.85, 6), null, 0, h + 0.6, Z).add(ball(0.08, 0), C.sun, 0, h + 1.03, Z);
  return [
    { build: () => new Parts().add(poly([[0, 0], [0.5, -0.12], [0.5, -0.4], [0, -0.52]], 0.05), C.red, 0, 0, 0).add(poly([[0.48, -0.12], [0.98, -0.12], [0.8, -0.27], [0.98, -0.42], [0.48, -0.4]], 0.05), tone(C.red, 0.8), 0, 0, 0).add(star(0.13, 0.08), C.page, 0.26, -0.26, 0), pose: (o, { near, done, t }) => void at(o, 0.05, h + 0.76 + span(done, 0.6, 1) * 0.24, Z).rotation.set(0, near * 0.35 * Math.sin(t * 3.5), 0) },
    {
      // A striped ball, like the ones in a gym.
      build: () => new Parts().add(carve(ball(0.24), (q) => [C.sun, C.page, C.red][Math.floor((Math.atan2(q.z, q.y) / Math.PI) * 3 + 6) % 3]!), null, 0, 0, 0),
      pose: (o, { near, done, t }) => {
        const up = Math.max(done * STEPS, near * (1 - done) * ((t * 1.4) % STEPS));
        const i = Math.min(STEPS - 1, Math.floor(up));
        const [from, to] = [stair(i), i + 1 < STEPS ? stair(i + 1) : { x: 0.36, y: h + 0.22, z: Z + 0.3 }];
        const u = up - i;
        at(o, from.x + (to.x - from.x) * u, from.y + (to.y - from.y) * u + 0.24 + 0.32 * Math.sin(Math.min(1, u) * Math.PI), from.z + (to.z - from.z) * u);
      },
    },
  ];
};

/** Play it: an arcade machine. Its stick and invaders move; done, the screen shows a star. */
export const h5pactivity: ModelOf = (p, c, f) => {
  const side = [[0.75, 0], [0.75, 1.05], [0.95, 1.24], [0.9, 1.38], [0.35, 1.62], [0.12, 2.56], [0.55, 2.7], [0.55, 3.24], [-0.75, 3.24], [-0.75, 0]] as const;
  p.add(carve(poly(side, 1.7), (_, n) => (n.z > 0.9 || n.x > 0.2 ? C.screen : tone(C.screen, 0.8))), null, 0, 0, -0.65, -Math.PI / 2);
  // Side boards with a brass edge and a painted bolt of colour.
  for (const s of [-1, 1]) {
    p.add(poly(side.map(([x, y]) => [x * 1.13, y * 1.025] as const), 0.08), C.sun, s * 0.92, 0, -0.65, -Math.PI / 2);
    p.add(poly(side.map(([x, y]) => [x * 1.05, y] as const), 0.16), c, s * 0.92, 0.02, -0.65, -Math.PI / 2);
    p.add(star(0.3, 0.02), C.sun, s * 1.01, 0.75, -0.62, Math.PI / 2).add(poly([[-0.72, 1.2], [0.74, 1.25], [0.6, 1.42], [-0.72, 1.55]], 0.02), C.cream, s * 1.01, 0, -0.65, -Math.PI / 2);
  }
  // The lit sign over it, bulbs round its edge.
  p.add(board(1.66, 0.5, 0.08, 0.1), C.brassShade, 0, 2.97, -0.09).add(board(1.5, 0.36, 0.08, 0.08), C.lamp, 0, 2.97, -0.06).add(star(0.16, 0.06), c, 0, 2.97, 0);
  for (const s of [-1, 1]) p.flat(0.34, 0.07, c, s * 0.42, 3.02, -0.015).flat(0.24, 0.07, c, s * 0.42, 2.9, -0.015);
  for (let i = 0; i < 7; i++) for (const s of [-1, 1]) f.flat(0.07, 0.07, C.page, -0.72 + i * 0.24, 2.97 + s * 0.22, -0.04, 0, 0, Math.PI / 4);
  // The screen in its bezel: score, stars, a ship that shoots, a glare across the glass.
  const tilt = -0.235;
  const s = new Parts().add(board(1.66, 1.02, 0.08, 0.1), C.dark, 0, 0, 0).add(board(1.42, 0.84, 0.06, 0.1), 0x7ff0d8, 0, 0, 0.03);
  s.flat(1.3, 0.09, 0x3cbfa6, 0, -0.36, 0.065).flat(0.5, 0.05, C.screen, -0.38, 0.35, 0.065).flat(0.22, 0.05, C.red, 0.5, 0.35, 0.065);
  s.add(poly([[-0.13, 0], [0.13, 0], [0.13, 0.06], [0.03, 0.08], [0, 0.15], [-0.03, 0.08], [-0.13, 0.06]], 0.02), C.screen, 0.18, -0.31, 0.07).flat(0.035, 0.11, C.red, 0.18, -0.09, 0.066);
  p.append(s, 0, 2.11, -0.41, 0, tilt);
  f.add(faces([[[0.38, -0.4, 0], [0.5, -0.4, 0], [0.68, 0.3, 0], [0.68, 0.4, 0], 0xc9fff3]]), null, 0, 2.11, -0.31, 0, tilt);
  // The deck: a stick, three buttons in rings; under it the coin door.
  for (const [i, k] of [C.sun, C.green, C.red].entries()) p.add(bar(0.15, 0.05, C.dark, 8), null, 0.1 + i * 0.31, 1.56, 0.05, 0, 0.42).add(bar(0.1, 0.13, k, 8), null, 0.1 + i * 0.31, 1.59, 0.06, 0, 0.42);
  p.add(bar(0.19, 0.05, C.dark, 8), null, -0.42, 1.56, 0.05, 0, 0.42);
  p.add(board(0.98, 0.72, 0.06, 0.06), C.rockShade, 0, 0.6, 0.11).add(board(0.86, 0.6, 0.06, 0.05), C.dark, 0, 0.6, 0.14);
  for (const x of [-0.2, 0.2]) p.flat(0.22, 0.28, C.red, x, 0.68, 0.175).flat(0.05, 0.17, C.lamp, x, 0.7, 0.18);
  p.flat(0.5, 0.1, 0x14161c, 0, 0.4, 0.175);
  nails(f, [[-0.43, 0.9, 0.14], [0.43, 0.9, 0.14], [-0.43, 0.3, 0.14], [0.43, 0.3, 0.14]], 0.045, C.sun);
  for (let i = -3; i <= 3; i++) f.flat(0.05, 0.13, C.dark, i * 0.16, 2.635, -0.31, 0, 1.24);
  return [
    { build: () => new Parts().add(bar(0.045, 0.4, C.rock, 5), null, 0, 0.18, 0).add(ball(0.17), C.red, 0, 0.42, 0), pose: (o, { near, t }) => void at(o, -0.42, 1.56, 0.05).rotation.set(0.25, 0, near * 0.45 * Math.sin(t * 3.1)) },
    {
      // Two rows of invaders with eyes and feet.
      build: () => [[-0.42, 0.13], [0, 0.13], [0.42, 0.13], [-0.21, -0.1], [0.21, -0.1]].reduce((g, [x, y]) => {
        g.box(0.22, 0.12, 0.05, c, x!, y!, 0);
        for (const e of [-1, 1]) g.flat(0.045, 0.05, C.page, x! + e * 0.05, y! + 0.01, 0.028).flat(0.05, 0.05, c, x! + e * 0.085, y! - 0.08, 0.02).flat(0.035, 0.05, c, x! + e * 0.07, y! + 0.08, 0.02);
        return g;
      }, new Parts()),
      pose: (o, { near, done, t }) => {
        at(o, near * 0.12 * Math.sign(Math.sin(t * 5)), 2.17, -0.33).rotation.set(tilt, 0, 0);
        size(o, 1 - span(done, 0, 0.4));
      },
    },
    prize(goldStar(0.42, 0.2), 0, 2.13, -0.3, tilt),
  ];
};

const LEAN = 0.72;
/** A spot (u across, v up the board, h off it) of the leaning board. */
const onBoard = (u: number, v: number, h: number): [number, number, number] => [u, 1.62 + v * Math.sin(LEAN) + h * Math.cos(LEAN), -0.62 - v * Math.cos(LEAN) + h * Math.sin(LEAN)];
/** The track from start to crown, in squares. */
const TRACK: readonly (readonly [number, number])[] = [[-1.2, -0.95], [-0.6, -0.95], [0, -0.95], [0.6, -0.95], [1.2, -0.95], [1.2, -0.35], [0.6, -0.35 + 0.05], [0, -0.3], [-0.6, -0.3], [-1.2, -0.3], [-1.2, 0.35], [-0.6, 0.35], [0, 0.35], [0.6, 0.35], [1.15, 0.65]];
/** A whole lesson in one box, played from start to end: a board game. Its die rolls; done, the pawn stands on the crown. */
export const scorm: ModelOf = (p, c, f) => {
  const tilt = LEAN - Math.PI / 2;
  // The box it unfolds from: a wooden frame with brass corners, hinged across the middle.
  const g = new Parts().add(new BoxGeometry(3.5, 2.75, 0.2), c, 0, 0, -0.1).add(board(3.24, 2.48, 0.06, 0.06), C.page, 0, 0, 0.01);
  for (const s of [-1, 1]) {
    g.add(plank(3.62, 0.15, 0.28), null, 0, s * 1.35, -0.06).add(plank(0.15, 2.8, 0.28), null, s * 1.74, 0, -0.06);
    for (const t of [-1, 1]) g.add(poly([[0, 0], [-s * 0.42, 0], [0, -t * 0.42]], 0.32), C.sun, s * 1.84, t * 1.45, -0.06);
    g.add(bar(0.06, 0.3, C.sun, 6), null, s * 1.74, 0, 0.1);
  }
  g.flat(3.24, 0.035, C.creamShade, 0, 0, 0.043);
  // The land between the squares: a pond, a tree, a hill.
  g.add(dot(0.24, 9), C.sky, 0.32, 0.76, 0.045).add(dot(0.19, 7), C.green, -0.9, 0.78, 0.045).add(dot(0.13, 7), 0x8fcf7e, -1.18, 0.86, 0.05).add(dot(0.13, 7), 0x8fcf7e, -0.32, 0.86, 0.045);
  p.append(g, ...onBoard(0, -0.05, 0), 0, tilt);
  for (const s of [-1, 1]) p.add(plank(0.2, 2.1, 0.2), null, s * 1.2, 1.0, -1.62).add(plank(0.16, 0.14, 1.5), null, s * 1.2, 0.45, -0.95);
  const hues = [C.red, C.sun, C.green, C.sky, C.orange, C.purple];
  TRACK.forEach(([u, v], i) => {
    if (i === TRACK.length - 1) return;
    const k = hues[i % 6]!;
    p.add(carve(new BoxGeometry(0.53, 0.5, 0.09), (_, n) => (n.z > 0.9 ? k : tone(k, 0.72))), null, ...onBoard(u, v, 0.07), 0, tilt);
    // Where the way goes on: a dot between squares, a star now and then.
    if (i % 4 === 2) p.add(star(0.16, 0.02), C.page, ...onBoard(u, v, 0.125), 0, tilt);
    else f.add(dot(0.07, 6), C.page, ...onBoard(u, v, 0.118), 0, tilt);
  });
  const [cu, cv] = TRACK[TRACK.length - 1]!;
  p.add(poly([[-0.42, -0.28], [0.42, -0.28], [0.5, 0.32], [0.2, 0.05], [0, 0.42], [-0.2, 0.05], [-0.5, 0.32]], 0.12), C.sun, ...onBoard(cu, cv, 0.09), 0, tilt).add(new BoxGeometry(0.86, 0.13, 0.16), C.brassShade, ...onBoard(cu, cv - 0.24, 0.1), 0, tilt);
  for (const [x, y, k] of [[-0.24, -0.24, C.red], [0, -0.24, C.sky], [0.24, -0.24, C.green]] as const) p.add(new OctahedronGeometry(0.06), k, ...onBoard(cu + x, cv + y, 0.19), 0, tilt);
  return [
    {
      build: () => new Parts().add(lathe([[0.32, 0], [0.32, 0.08], [0.24, 0.13], [0.13, 0.26], [0.1, 0.46], [0.18, 0.5], [0.18, 0.55], [0, 0.56]], 9, C.blue), null, 0, 0, 0).add(ball(0.22), C.blue, 0, 0.72, 0).add(new CylinderGeometry(0.325, 0.325, 0.04, 9), C.sun, 0, 0.05, 0),
      pose: (o, { near, done, t }) => {
        const u = done * (TRACK.length - 1);
        const i = Math.min(TRACK.length - 2, Math.floor(u));
        const k = u - i;
        const [a, b] = [TRACK[i]!, TRACK[i + 1]!];
        at(o, ...onBoard(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, 0.1 + 0.3 * Math.sin(k * Math.PI) + near * (1 - done) * 0.18 * hop(t, 1.1))).rotation.x = 0.35;
      },
    },
    {
      // A bone die, its pips let in, the one in red.
      build: () => {
        const d = new Parts().add(roundedPanel(0.86, 0.86, 0.86, 0.14, 0.08), C.page, 0, 0, 0);
        const pip = (x: number, y: number, z: number, yaw: number, pitch: number, k: number = C.dark, r = 0.09): void => void d.add(dot(r, 7), k, x, y, z, yaw, pitch);
        for (const [x, y] of [[-0.22, 0.22], [0.22, 0.22], [0, 0], [-0.22, -0.22], [0.22, -0.22]] as const) pip(x, y, 0.435, 0, 0);
        for (const [x, z] of [[-0.2, -0.2], [0.2, 0.2]] as const) pip(x, 0.435, z, 0, -Math.PI / 2);
        for (const s of [-1, 1]) pip(s * 0.435, 0, 0, (s * Math.PI) / 2, 0, C.red, 0.13);
        for (const x of [-0.2, 0.2]) for (const z of [-0.2, 0.2]) pip(x, -0.435, z, 0, Math.PI / 2);
        for (const [x, y] of [[-0.2, 0.2], [0, 0], [0.2, -0.2]] as const) pip(x, y, -0.435, Math.PI, 0);
        return d;
      },
      pose: (o, { near, t }) => {
        const turn = near === 0 ? 0 : Math.floor(t * 0.7) + span((t * 0.7) % 1, 0, 0.55);
        at(o, 1.3, 0.46 + near * 0.6 * Math.sin(Math.min(1, ((t * 0.7) % 1) / 0.55) * Math.PI), 0.55).rotation.set((turn * Math.PI) / 2, -0.35, 0);
      },
    },
  ];
};

/** The strokes of 1, 2 and 3 as x, y, w, h. */
const DIGITS: readonly (readonly (readonly [number, number, number, number])[])[] = [
  [[0, 0, 0.14, 0.62], [-0.1, 0.22, 0.12, 0.13], [0, -0.27, 0.36, 0.1]],
  [[0, 0.27, 0.42, 0.13], [0.15, 0.13, 0.13, 0.3], [0, 0, 0.42, 0.13], [-0.15, -0.13, 0.13, 0.3], [0, -0.27, 0.42, 0.13]],
  [[0, 0.27, 0.42, 0.13], [0.15, 0, 0.13, 0.66], [0.02, 0, 0.34, 0.13], [0, -0.27, 0.42, 0.13]],
];
/** Pages that follow each other: a toy train carrying 1, 2, 3. It puffs to and fro; done, the signal is green. */
export const imscp: ModelOf = (p, c, f) => {
  for (const z of [-0.95, -0.25]) p.box(3.9, 0.08, 0.1, C.iron, 0, 0.22, z);
  for (let i = 0; i < 7; i++) p.add(plank(0.26, 0.14, 1.25), null, -1.68 + i * 0.56, 0.1, -0.6, ((i * 5) % 3) * 0.05 - 0.05);
  for (let i = 0; i < 7; i++) for (const z of [-0.95, -0.25]) f.add(bar(0.04, 0.05, C.rock, 5), null, -1.68 + i * 0.56, 0.2, z + 0.1);
  // A buffer at the end of the line, and the signal on its post.
  for (const z of [-0.95, -0.25]) p.add(plank(0.13, 0.6, 0.13), null, -1.98, 0.42, z);
  p.add(plank(0.13, 0.2, 1.0), null, -1.92, 0.62, -0.6);
  p.add(bar(0.075, 2.95, C.cream, 6), null, 1.78, 1.48, -1.3).add(ball(0.15, 0), C.sun, 1.78, 3.04, -1.3).add(bar(0.17, 0.3, C.iron, 6), null, 1.78, 0.15, -1.3).add(new CylinderGeometry(0.085, 0.085, 0.3, 6), C.red, 1.78, 1.9, -1.3);
  const wheel = (g: Parts, x: number, r: number): void => {
    for (const s of [-1, 1]) g.add(bar(r, 0.11, C.dark, 9, r, 1.5).rotateX(Math.PI / 2), null, x, r + 0.26, -0.6 + s * 0.42);
    g.add(dot(r * 0.72, 9), C.red, x, r + 0.26, -0.118).add(star(r * 0.68, 0.02, 5, 0.3), C.sun, x, r + 0.26, -0.11);
  };
  const ride = (near: number, done: number, t: number): number => near * (1 - done) * 0.13 * Math.sin(t * 1.6);
  return [
    {
      build: () => {
        const g = new Parts();
        // The engine: a boiler in brass hoops, funnel, dome, lamp, and a cab with its window lit.
        g.box(1.35, 0.18, 0.8, C.dark, 1.08, 0.64, -0.6).add(bar(0.37, 0.95, c, 12, 0.37, 0.85).rotateZ(Math.PI / 2), null, 1.25, 1.1, -0.6);
        for (const [x, r] of [[1.0, 0.39], [1.38, 0.39], [1.72, 0.41]] as const) g.add(new CylinderGeometry(r, r, 0.07, 12).rotateZ(Math.PI / 2), C.sun, x, 1.1, -0.6);
        g.add(new CylinderGeometry(0.33, 0.33, 0.04, 10).rotateZ(Math.PI / 2), C.dark, 1.76, 1.1, -0.6).add(bar(0.11, 0.12, C.lamp, 7).rotateZ(Math.PI / 2), null, 1.83, 1.2, -0.6);
        g.add(lathe([[0.12, 0], [0.13, 0.3], [0.26, 0.5], [0.26, 0.58], [0.18, 0.58], [0.12, 0.5]], 8, C.dark), null, 1.47, 1.42, -0.6).add(lathe([[0.17, 0], [0.17, 0.12], [0, 0.26]], 8, C.sun), null, 1.1, 1.44, -0.6);
        g.box(0.62, 1.15, 0.84, c, 0.62, 1.28, -0.6).box(0.42, 0.44, 0.86, C.cream, 0.62, 1.52, -0.6).box(0.32, 0.34, 0.88, C.lamp, 0.62, 1.52, -0.6).box(0.42, 0.05, 0.87, C.sun, 0.62, 1.02, -0.6);
        g.add(poly([[-0.46, 0], [0.46, 0], [0.36, 0.13], [-0.36, 0.13]], 1.05), C.red, 0.62, 1.86, -0.6);
        wheel(g, 0.72, 0.28), wheel(g, 1.42, 0.28);
        g.box(0.82, 0.07, 0.05, C.rock, 1.07, 0.5, -0.09);
        // Plank wagons, each with its page standing in it.
        for (const [i, x] of [-0.12, -0.92, -1.72].entries()) {
          const k = [C.teal, C.coral, C.blue][i]!;
          g.box(0.74, 0.4, 0.8, tone(k, 0.8), x, 0.74, -0.6).flat(0.74, 0.17, k, x, 0.86, -0.19).flat(0.74, 0.17, k, x, 0.65, -0.19);
          for (const s of [-1, 1]) g.box(0.07, 0.46, 0.05, C.cream, x + s * 0.34, 0.75, -0.185);
          g.box(0.18, 0.08, 0.12, C.iron, x + 0.42, 0.62, -0.6);
          wheel(g, x, 0.2);
          g.add(poly([[-0.37, 0], [0.37, 0], [0.37, 0.98], [0.2, 1.15], [-0.37, 1.15]], 0.08), C.page, x, 0.9, -0.55).add(poly([[0.2, 0.98], [0.37, 0.98], [0.2, 1.15]], 0.1), C.creamShade, x, 0.9, -0.55);
          for (const [dx, dy, w, h] of DIGITS[2 - i]!) g.flat(w, h, C.dark, x + dx, 1.5 + dy, -0.505);
        }
        return g;
      },
      pose: (o, { near, done, t }) => void at(o, 0.05 + ride(near, done, t), 0, 0),
    },
    ...[0, 1, 2].map((i): Mover => ({
      build: () => new Parts().add(ball(0.2 + i * 0.06), C.page, 0, 0, 0),
      pose: (o, { near, t }) => {
        const k = near === 0 ? i / 3 : (t * 0.5 + i / 3) % 1;
        size(at(o, 1.5 - k * 0.6, 2.2 + k * 0.95, -0.6), near === 0 ? 1 : Math.sin(Math.min(1, k * 1.15 + 0.12) * Math.PI) ** 0.5);
      },
    })),
    ...([[C.red, 0], [C.green, -0.7]] as const).map(([k, roll], i): Mover => ({
      build: () => new Parts().add(poly([[0.05, -0.14], [0.05, 0.14], [-0.92, 0.14], [-0.8, 0], [-0.92, -0.14]], 0.08), k, 0, 0, 0).flat(0.1, 0.27, C.page, -0.62, 0, 0.045).add(bar(0.1, 0.12, C.lamp, 7).rotateX(Math.PI / 2), null, 0.02, 0, 0.04),
      pose: (o, { done }) => {
        at(o, 1.78, 2.7, -1.18).rotation.z = roll;
        size(o, i ? pop(span(done, 0.4, 0.9)) : 1 - span(done, 0.2, 0.5));
      },
    })),
  ];
};

/** Plug in a machine from outside: a giant plug at its socket. It noses in; done, it is in and the spark is lit. */
export const lti: ModelOf = (p, c, f) => {
  const [Y, Z] = [1.62, -0.65];
  // The machine: a box on a riveted foot, a face plate round the socket, vents, a dial and its lamps.
  p.add(stone(1.5, 0.2, 1.4, 1), null, 1.15, 0.1, Z).box(1.0, 0.85, 1.1, C.cream, 1.15, 0.6, Z).add(roundedPanel(1.3, 1.3, 1.35, 0.2), c, 1.15, Y, Z);
  p.box(0.08, 0.96, 1.05, C.cream, 0.49, Y, Z).box(0.06, 0.62, 0.7, tone(c, 0.7), 0.46, Y, Z);
  for (const s of [-1, 1]) p.box(0.06, 0.18, 0.3, C.dark, 0.43, Y + s * 0.24, Z);
  p.add(dot(0.36, 14), C.brassShade, 1.15, Y + 0.12, 0.035).add(dot(0.3, 14), C.page, 1.15, Y + 0.12, 0.042).flat(0.045, 0.27, C.red, 1.09, Y + 0.18, 0.052, 0, 0, 0.5).add(dot(0.05, 6), C.dark, 1.15, Y + 0.08, 0.056);
  for (let i = 0; i < 5; i++) f.flat(0.03, 0.07, C.dark, 1.15 + Math.sin(-1.2 + i * 0.6) * 0.24, Y + 0.12 + Math.cos(-1.2 + i * 0.6) * 0.24, 0.05, 0, 0, 1.2 - i * 0.6);
  for (const [i, k] of [C.red, C.lamp, C.green].entries()) p.add(bar(0.07, 0.05, k, 7).rotateX(Math.PI / 2), null, 0.93 + i * 0.22, Y - 0.4, 0.04);
  for (let i = 0; i < 3; i++) p.flat(0.66, 0.07, C.dark, 1.15, 0.42 + i * 0.16, -0.095);
  nails(f, [-1, 1].flatMap((s) => [-1, 1].map((t) => [1.15 + s * 0.52, Y + t * 0.52, 0.02] as const)), 0.05, C.sun);
  for (const s of [-1, 1]) for (const t of [-1, 1]) f.add(bar(0.05, 0.04, C.sun, 5).rotateZ(Math.PI / 2), null, 0.44, Y + s * 0.4, Z + t * 0.44);
  // The cable lies in a coil and climbs to the plug.
  const coil = Array.from({ length: 11 }, (_, i): P3 => [-1.0 + Math.cos(i * 1.05) * 0.5, 0.12 + i * 0.022, 0.25 + Math.sin(i * 1.05) * 0.42]);
  p.add(tube([...coil, [-1.62, 0.5, 0], [-1.86, 1.1, -0.45], [-1.76, Y - 0.06, Z], [-1.35, Y, Z]], 0.1, 34, 5), C.dark, 0, 0, 0);
  p.add(plank(0.34, Y - 0.62, 0.5), null, -0.82, (Y - 0.62) / 2, Z).add(plank(0.9, 0.12, 0.75), null, -0.82, 0.06, Z).add(poly([[-0.4, 0.2], [-0.32, 0], [0.32, 0], [0.4, 0.2]], 0.34), C.woodShade, -0.82, Y - 0.66, Z, Math.PI / 2);
  const bolt = (k: number, back: number) => (): Parts => {
    const pts = [[0.05, 0.5], [-0.3, -0.05], [-0.03, -0.05], [-0.12, -0.55], [0.32, 0.12], [0.03, 0.12], [0.26, 0.5]] as const;
    return new Parts().add(poly(pts.map(([x, y]) => [x * 1.24, y * 1.18] as const), 0.14), back, 0, 0, 0).add(poly(pts, 0.24), k, 0, 0, 0);
  };
  return [
    {
      build: () => {
        const g = new Parts().add(bar(0.6, 0.95, C.dark, 12, 0.4, 1.5).rotateZ(-Math.PI / 2), null, 0, 0, 0);
        for (const [x, r] of [[-0.36, 0.5], [-0.16, 0.54], [0.04, 0.58]] as const) g.add(new CylinderGeometry(r, r, 0.07, 12).rotateZ(Math.PI / 2), C.iron, x, 0, 0);
        g.add(bar(0.66, 0.17, c, 12, 0.66, 0.85).rotateZ(Math.PI / 2), null, 0.44, 0, 0).add(bar(0.17, 0.6, C.iron, 6).rotateZ(Math.PI / 2), null, -0.7, 0, 0);
        for (const s of [-1, 1]) g.box(0.5, 0.14, 0.24, C.sun, 0.76, s * 0.24, 0).box(0.1, 0.06, 0.25, C.brassShade, 0.9, s * 0.24, 0);
        return g;
      },
      pose: (o, { near, done, t }) => void at(o, -0.78 + 0.55 * Math.max(span(done, 0, 0.4), near * 0.45 * (0.5 - 0.5 * Math.cos(t * 2.8))), Y, Z),
    },
    { build: bolt(C.rock, C.rockShade), pose: (o, { done }) => size(at(o, 1.15, 2.82, Z), 0.8 * (1 - span(done, 0.35, 0.5))) },
    { build: bolt(C.sun, C.page), pose: (o, { done }) => size(at(o, 1.15, 2.85, Z), 1.06 * pop(span(done, 0.4, 0.9))) },
  ];
};

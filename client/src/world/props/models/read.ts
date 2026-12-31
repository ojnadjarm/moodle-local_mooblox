import { BoxGeometry, ConeGeometry, CylinderGeometry, TorusGeometry, Vector3 } from 'three';
import { lathe } from '../../landmarks/shapes';
import type { Mover } from '../activity-prop';
import { bar, board, carve, cloth, dot, faces, lash, nails, plank, pole, rope, tone, type P3 } from '../craft';
import { Parts } from '../parts';
import { ball, globe, letter, poly, PropColour as C, rod, sheet, star, tube } from '../prop-shapes';
import { at, goldStar, hop, pop, prize, size, span, tickBadge } from './motion';
import type { ModelOf } from './index';

/** `n` lines of writing `w` wide from height `y` down, the last one short. */
export function lines(p: Parts, x: number, y: number, z: number, w: number, n: number, step: number, yaw = 0, colour: number = C.ink): Parts {
  for (let i = 0; i < n; i++) {
    const short = i === n - 1 ? 0.6 : 1;
    p.flat(w * short, 0.08, colour, x - (w * (1 - short) * Math.cos(yaw)) / 2, y - i * step, z + (w * (1 - short) * Math.sin(yaw)) / 2, yaw);
  }
  return p;
}

const OPEN = 0.32;
/** How far the paper swells over the cover, by its distance from the spine. */
const SWELL = [[0, 0.06], [0.2, 0.28], [0.6, 0.34], [1.2, 0.27], [1.84, 0.16]] as const;
/** Read it chapter by chapter: a bound book as tall as a kid on its rest, its chapters on tabs. A page turns; the last one has a star. */
export const book: ModelOf = (p, c, f) => {
  const Y = 1.7;
  for (const s of [-1, 1]) {
    const yaw = -s * OPEN;
    const out = (d: number, z: number): [number, number] => [s * (Math.cos(OPEN) * d - Math.sin(OPEN) * z), Math.sin(OPEN) * d + Math.cos(OPEN) * z - 0.75];
    const on = (g: Parts, d: number, y: number, z: number, tilt = 0): void => {
      const [x, q] = out(d, z);
      p.append(g, x, y, q, yaw + tilt);
    };
    // Cover with brass corners, and the block of pages that swells from the spine.
    on(new Parts().add(board(2.04, 3.1, 0.13, 0.08), c, 0, 0, 0), 1.02, Y, 0);
    for (const t of [-1, 1]) on(new Parts().add(poly([[0, 0], [-s * 0.42, 0], [0, -t * 0.42]], 0.19), C.sun, 0, 0, 0), 2.06, Y + t * 1.57, 0);
    on(new Parts().add(poly([...SWELL, [1.84, 0], [0, 0]].map(([d, z]) => [s * d!, -z!] as const), 2.84).rotateX(-Math.PI / 2), C.page, 0, 0, 0), 0, Y, 0.03);
    for (const z of [0.05, 0.09, 0.13]) {
      const [[x0, z0], [x1, z1]] = [out(1.85, z), out(1.85, z + 0.018)];
      const edge: P3[] = [[x0, 0.3, z0], [x1, 0.3, z1], [x1, 3.1, z1], [x0, 3.1, z0]];
      f.add(faces([[...(s > 0 ? [edge[1]!, edge[0]!, edge[3]!, edge[2]!] : edge) as [P3, P3, P3, P3], C.creamShade]]), null, 0, 0, 0);
    }
    // The rest it stands on: a chock and a lip under each cover.
    on(new Parts().add(plank(1.7, 0.14, 0.62), null, 0, 0.07, 0).add(plank(1.7, 0.3, 0.1), null, 0, 0.15, 0.34), 1.12, 0, 0.12);
    if (s > 0) {
      const g = new Parts().add(star(0.24, 0.02), C.sun, 0, 0.75, 0);
      on(lines(g, 0, 0.3, 0.01, 1.1, 4, 0.26), 1.1, Y, 0.33, 0.14);
      continue;
    }
    // The picture: a volcano, its lit and its dark side, lava down one flank, smoke over it.
    const g = new Parts().add(board(1.36, 1.26, 0.05, 0.06), C.creamShade, 0, 0.62, 0).flat(1.24, 1.14, C.sky, 0, 0.62, 0.03);
    g.add(poly([[-0.62, 0.05], [0.62, 0.05], [0.62, 0.3], [0.3, 0.42], [-0.1, 0.26], [-0.62, 0.4]], 0.02), C.green, 0, 0, 0.04);
    g.add(poly([[-0.5, 0.05], [0.06, 0.05], [0.0, 0.72], [-0.14, 0.72]], 0.03), C.woodShade, 0, 0, 0.055).add(poly([[0.06, 0.05], [0.5, 0.05], [0.14, 0.72], [0, 0.72]], 0.03), 0xa8683f, 0, 0, 0.055);
    g.add(poly([[-0.14, 0.74], [0.14, 0.74], [0.2, 0.5], [0.13, 0.55], [0.1, 0.28], [0.03, 0.5], [-0.05, 0.42], [-0.08, 0.58]], 0.03), C.red, 0, 0, 0.075);
    for (const [x, y, r] of [[0, 0.88, 0.12], [0.12, 1.0, 0.1], [0.26, 1.07, 0.07]] as const) g.add(dot(r, 7), C.page, x, y, 0.05);
    lines(g, 0, -0.32, 0, 1.3, 3, 0.26);
    on(g, 1.0, Y + 0.1, 0.33, -0.14);
  }
  // Spine with its raised bands, the ribbon out of it, the chapters' tabs.
  p.add(bar(0.17, 3.1, tone(c, 0.85), 6), null, 0, Y, -0.84);
  for (const y of [-1, 0, 1]) p.add(new CylinderGeometry(0.21, 0.21, 0.12, 6), C.sun, 0, Y + y, -0.84);
  p.add(poly([[-0.13, 0], [0.13, 0], [0.13, -0.62], [0, -0.47], [-0.13, -0.62]], 0.05), C.red, 0, 0.5, -0.3, 0, -0.1);
  [C.red, C.sun, C.green].forEach((k, i) => {
    p.add(poly([[-0.2, -0.2], [0.18, -0.2], [0.28, -0.1], [0.28, 0.1], [0.18, 0.2], [-0.2, 0.2]], 0.1), k, 2.04, 2.72 - i * 0.54, 0.0, -OPEN);
    f.flat(0.22, 0.06, C.page, 2.08, 2.72 - i * 0.54, 0.07, -OPEN);
  });
  return [{
    build: () => {
      const g = new Parts().add(poly([[0, -1.36], [1.6, -1.36], [1.74, -1.22], [1.74, 1.36], [0, 1.36]], 0.03), C.page, 0, 0, 0);
      g.add(board(0.4, 0.4, 0.02, 0.05), c, 0.5, 1.0, 0.025).add(star(0.13, 0.02), C.page, 0.5, 1.0, 0.04);
      lines(g, 1.2, 1.1, 0.025, 0.75, 1, 1), lines(g, 1.2, 0.9, 0.025, 0.75, 1, 1);
      lines(g, 0.94, 0.62, 0.025, 1.28, 6, 0.28).flat(0.14, 0.05, C.ink, 0.94, -1.2, 0.025);
      return g.add(star(0.6, 0.05), C.sun, 0.93, 0.15, -0.045).flat(0.9, 0.08, C.ink, 0.93, -0.75, -0.025, Math.PI);
    },
    pose: (o, { near, done, t }) => {
      const turned = Math.max(span(done, 0, 0.7), near * (1 - span(done, 0, 0.3)) * (0.5 - 0.5 * Math.cos(t * 1.7)) * 0.8);
      at(o, 0, Y, -0.29).rotation.y = -OPEN - turned * (Math.PI - OPEN * 2 - 0.06);
    },
  }];
};

/** One thing to read: a parchment scroll in its cradle. Reading glasses glide along its lines; a wax seal closes it. */
export const page: ModelOf = (p, c, f) => {
  // Parchment with a worn edge, rolled on turned rods.
  const worn = [0, 0.05, -0.02, 0.06, 0.01, 0.04, 0];
  const side = (s: number): (readonly [number, number])[] => worn.map((k, i) => [s * (1.16 - k), -1.25 + (i * 2.5) / 6] as const);
  p.add(carve(poly([...side(1), ...side(-1).reverse()], 0.08), (_, n) => (n.z > 0.5 ? C.page : C.creamShade)), null, 0, 1.68, -0.6);
  p.flat(2.2, 0.14, C.creamShade, 0, 2.66, -0.55).flat(2.2, 0.1, C.creamShade, 0, 0.72, -0.55);
  for (const y of [0.44, 2.94]) {
    p.add(bar(0.25, 2.36, C.page, 9, 0.25, 0.82).rotateZ(Math.PI / 2), null, 0, y, -0.6);
    for (const s of [-1, 1]) {
      p.add(lathe([[0.1, 0], [0.1, 0.22], [0.22, 0.34], [0.18, 0.5], [0, 0.6]], 7, C.sun).rotateZ((-s * Math.PI) / 2), null, s * 1.16, y, -0.6);
      f.add(dot(0.17), C.creamShade, s * 1.185, y, -0.6, (s * Math.PI) / 2).add(dot(0.13), C.wood, s * 1.19, y, -0.6, (s * Math.PI) / 2);
    }
  }
  for (const s of [-1, 1]) p.add(carve(poly([[-0.42, 0], [0.42, 0], [0.34, 0.34], [0.2, 0.2], [-0.2, 0.2], [-0.34, 0.34]], 0.2), (_, n) => (n.y > 0.3 ? C.wood : C.woodShade)), null, s * 0.8, 0, -0.6, Math.PI / 2);
  // A painted initial, its heading and what it says.
  p.add(board(0.56, 0.56, 0.05, 0.06), c, -0.72, 2.24, -0.54).add(letter('A', 0.36, 0.03), C.sun, -0.72, 2.24, -0.5);
  p.flat(1.3, 0.2, c, 0.32, 2.4, -0.55);
  lines(p, 0.32, 2.1, -0.55, 1.3, 1, 1);
  lines(p, 0, 1.76, -0.55, 1.86, 4, 0.27);
  return [
    {
      build: () => {
        const g = new Parts();
        for (const s of [-1, 1]) {
          g.add(new TorusGeometry(0.34, 0.065, 5, 12), C.dark, s * 0.45, 0, 0).add(dot(0.31, 12), C.glass, s * 0.45, 0, 0.01).add(dot(0.31, 12), C.glass, s * 0.45, 0, 0, Math.PI);
          g.add(new BoxGeometry(0.06, 0.07, 0.5), C.dark, s * 0.8, 0.06, -0.26).add(new BoxGeometry(0.06, 0.2, 0.07), C.dark, s * 0.8, 0.0, -0.5).add(ball(0.06, 0), C.sun, s * 0.8, 0.06, 0.02);
          g.flat(0.07, 0.24, C.page, s * 0.45 - 0.1, 0.06, 0.02, 0, 0, -0.5);
        }
        return g.add(new TorusGeometry(0.12, 0.045, 4, 6, Math.PI), C.dark, 0, 0.03, 0);
      },
      pose: (o, { near, t }) => {
        const line = (t * 0.45) % 3;
        const u = line % 1;
        at(o, near * (u - 0.5) * 0.9, 3.04 + near * (1.86 - Math.floor(line) * 0.27 - 3.04), -0.24 + near * 0.1).rotation.x = -0.3 * (1 - near);
      },
    },
    prize(() => new Parts().add(poly([[-0.3, 0], [-0.05, 0], [-0.12, -0.7], [-0.24, -0.55], [-0.4, -0.65]], 0.05), C.red, 0, 0, -0.04).add(poly([[0.3, 0], [0.05, 0], [0.12, -0.7], [0.24, -0.55], [0.4, -0.65]], 0.05), tone(C.red, 0.8), 0, 0, -0.04).add(star(0.42, 0.13, 9, 0.88), C.red, 0, 0, 0).add(star(0.22, 0.06), C.sun, 0, 0, 0.09), 0.78, 1.12, -0.42),
  ];
};

/** A file to open: its sheets stand in a wooden block, held by a giant paper clip that slides; done, it is stamped. */
export const resource: ModelOf = (p, c, f) => {
  p.add(plank(2.0, 0.3, 0.36), null, 0, 0.15, -0.26).add(plank(2.0, 0.42, 0.3), null, 0, 0.21, -0.92).add(plank(1.8, 0.12, 0.4), null, 0, 0.06, -0.6);
  const yaw = 0.12;
  p.add(sheet(2.15, 2.85, 0.05, 0.1), C.creamShade, 0.1, 1.68, -0.74, yaw, 0, -0.07).add(sheet(2.15, 2.85, 0.05, 0.1), C.sky, -0.06, 1.66, -0.67, yaw, 0, 0.045);
  const front = new Parts().add(sheet(2.15, 2.9, 0.06, 0.62), C.page, 0, 0, 0);
  front.add(poly([[0, 0], [0.6, 0], [0, 0.6]], 0.09), c, 0.46, 0.84, 0.01);
  front.flat(0.95, 0.2, c, 0.02, 1.06, 0.035);
  // What the file holds: a chart that climbs, and its words.
  front.add(board(1.76, 0.98, 0.03, 0.06), 0xdcebfb, 0, 0.24, 0.035);
  ([[0.24, C.red], [0.4, C.sun], [0.56, C.green], [0.78, c]] as const).forEach(([h, k], i) => front.flat(0.24, h, k, -0.52 + i * 0.36, -0.17 + h / 2, 0.056));
  front.flat(1.5, 0.035, C.ink, 0, -0.18, 0.058);
  lines(front, 0, -0.5, 0.035, 1.76, 3, 0.25);
  p.append(front, 0, 1.62, -0.6, yaw);
  const pins = new Parts();
  nails(pins, [[-0.85, 0.15, 0], [0.85, 0.15, 0]], 0.06);
  f.append(pins, 0, 0, -0.08);
  for (let i = 0; i < 4; i++) f.flat(1.5, 0.02, 0xb4cdea, 0, 1.62 - 0.02 + i * 0.2, -0.558, yaw);
  return [
    {
      build: () => new Parts().add(tube([[-0.17, 0.5, 0], [-0.17, -0.6, 0], [0, -0.78, 0], [0.17, -0.6, 0], [0.17, 0.66, 0], [-0.08, 0.9, 0], [-0.33, 0.66, 0], [-0.33, -0.32, 0]], 0.065, 22, 5), C.red, 0, 0, 0),
      pose: (o, { near, t }) => void at(o, -0.55, 2.56 + near * 0.2 * Math.sin(t * 2.4), -0.44).rotation.set(0, yaw, near * 0.08 * Math.sin(t * 2.4)),
    },
    prize(tickBadge(0.5), 0.68, 0.98, -0.34),
  ];
};

/** How far the clapperboard sits below its own measures: its open arm must stay under the stone animal's chin. */
const DOWN = -0.15;
/** Watch: a clapperboard whose slate is the screen. It claps; done, the play button turns into a star. */
export const video: ModelOf = (body, _c, close) => {
  const [p, f] = [new Parts(), new Parts()];
  const strip = (q: Parts): Parts => {
    for (let i = 0; i < 6; i++) q.add(poly([[0.06, -0.17], [0.61, -0.17], [0.49, 0.17], [-0.06, 0.17]], 0.3), i % 2 ? C.dark : C.page, i * 0.55 - 0.02, 0, 0);
    return q;
  };
  p.add(board(3.5, 1.98, 0.16, 0.1), C.wood, 0, 1.16, -0.76).add(board(3.32, 1.82, 0.3, 0.08), C.dark, 0, 1.16, -0.7);
  for (const s of [-1, 1]) p.add(plank(0.34, 0.2, 1.0), null, s * 1.2, 0.25, -0.7);
  // The slate's three boxes, chalked: roll, scene, take.
  for (const [i, x] of [-1.02, 0, 1.02].entries()) {
    p.flat(0.94, 0.26, 0x454b5e, x, 1.87, -0.545);
    f.flat(0.36, 0.05, C.page, x - 0.2, 1.87, -0.54);
    for (let k = 0; k <= i; k++) f.flat(0.045, 0.16, C.page, x + 0.14 + k * 0.1, 1.87, -0.54);
  }
  // The film: a night over hills, and how far it has played.
  p.flat(3.0, 1.32, C.screen, 0, 1.02, -0.54).flat(3.0, 0.5, 0x35629f, 0, 0.88, -0.535);
  p.add(poly([[-1.5, 0], [1.5, 0], [1.5, 0.3], [0.95, 0.66], [0.45, 0.34], [-0.5, 0.78], [-1.1, 0.3], [-1.5, 0.46]], 0.02), 0x1b3563, 0, 0.36, -0.53);
  p.add(dot(0.15), C.lamp, 1.05, 1.42, -0.53);
  p.flat(2.6, 0.06, C.rockShade, 0, 0.5, -0.515).flat(0.9, 0.06, C.red, -0.85, 0.5, -0.51).add(dot(0.08), C.page, -0.4, 0.5, -0.505);
  p.append(strip(new Parts()), -1.65, 2.28, -0.7);
  p.add(rod(0.2, 0.4, 8), C.sun, -1.55, 2.46, -0.7, 0, Math.PI / 2);
  nails(f, [[-1.55, 2.46, -0.5]], 0.08);
  body.append(p, 0, DOWN);
  close.append(f, 0, DOWN);
  return [
    { build: () => strip(new Parts()), pose: (o, { near, done, t }) => void at(o, -1.65, 2.63 + DOWN, -0.7).rotation.set(0, 0, 0.17 * (1 - done) * (1 - near * hop(t, 0.8) ** 6)) },
    { build: () => new Parts().add(board(1.14, 0.8, 0.08, 0.16), C.page, 0, 0, 0).add(board(1.04, 0.7, 0.1, 0.14), C.red, 0, 0, 0.01).add(poly([[-0.16, -0.23], [0.25, 0], [-0.16, 0.23]], 0.08), C.page, 0, 0, 0.06), pose: (o, { near, done, t }) => size(at(o, 0, 1.08 + DOWN, -0.46), (1 - span(done, 0.1, 0.5)) * (1 + near * 0.06 * Math.sin(t * 4))) },
    prize(goldStar(0.66), 0, 1.06 + DOWN, -0.42),
  ];
};

/** Many files: an open card folder with its label and string. Its papers look out one after another; done, one comes up ticked. */
export const folder: ModelOf = (p, c, f) => {
  const [CARD, DARK] = [0xdb9f2c, 0xb97f1e];
  p.add(poly([[-1.65, 0], [1.65, 0], [1.65, 2.2], [0.1, 2.2], [-0.15, 2.52], [-1.4, 2.52], [-1.65, 2.3]], 0.12), CARD, 0, 0.05, -1.05);
  p.flat(1.1, 0.16, C.page, -0.78, 2.4, -0.985);
  p.add(board(3.3, 1.72, 0.12, 0.14), C.sun, 0, 0.92, -0.2, 0, 0.24).add(plank(3.1, 0.12, 0.8), null, 0, 0.06, -0.62);
  // Its sides fold in like a bellows.
  for (const s of [-1, 1]) {
    const [back, front, mid]: [P3, P3, P3][] = [[[s * 1.63, 0.1, -1.0], [s * 1.63, 2.0, -1.0], [0, 0, 0]], [[s * 1.6, 0.1, -0.42], [s * 1.6, 1.68, -0.06], [0, 0, 0]], [[s * 1.36, 0.1, -0.7], [s * 1.36, 1.78, -0.52], [0, 0, 0]]] as [P3, P3, P3][];
    const fold = (a: [P3, P3, P3], b: [P3, P3, P3], k: number): [P3, P3, P3, P3, number][] => [[a[0], b[0], b[1], a[1], k], [a[1], b[1], b[0], a[0], k]];
    p.add(faces([...fold(back!, mid!, DARK), ...fold(mid!, front!, CARD)]), null, 0, 0, 0);
  }
  // On the front: the crease, the label in its brass frame, and the string that ties it shut.
  const g = new Parts();
  g.flat(3.0, 0.05, 0xffdf8c, 0, 0.83, 0.065).flat(3.1, 0.04, CARD, 0, -0.55, 0.065);
  g.add(board(1.5, 0.66, 0.05, 0.08), C.brassShade, -0.66, 0.2, 0.08).flat(1.32, 0.48, c, -0.66, 0.2, 0.11);
  g.flat(0.95, 0.08, C.page, -0.66, 0.29, 0.115).flat(0.6, 0.08, C.page, -0.83, 0.13, 0.115);
  for (const y of [0.52, -0.16]) g.add(rod(0.14, 0.08, 8), C.red, 0.92, y, 0.1, 0, Math.PI / 2);
  p.append(g, 0, 0.92, -0.2, 0, 0.24);
  const tie = new Parts().add(rope([[0.92, 0.7, 0.11], [1.1, 0.5, 0.11], [0.92, 0.18, 0.11], [0.74, -0.18, 0.11], [0.92, -0.36, 0.11], [1.1, -0.16, 0.11], [0.92, 0.18, 0.12], [0.74, 0.5, 0.11], [0.92, 0.7, 0.11]], 0.022, 14), C.page, 0, 0, 0);
  nails(tie, [[-1.34, 0.2, 0.1], [0.02, 0.2, 0.1], [0.92, 0.52, 0.14], [0.92, -0.16, 0.14]], 0.045, C.sun);
  f.append(tie, 0, 0.92, -0.2, 0, 0.24);
  const inside: ((q: Parts) => void)[] = [
    (q) => void lines(q, -0.02, 0.62, 0.04, 0.8, 3, 0.18),
    (q) => void q.flat(0.95, 0.5, C.page, 0, 0.55, 0.04).add(poly([[-0.42, 0], [0.42, 0], [0.16, 0.3], [0.04, 0.18], [-0.14, 0.4]], 0.02), C.green, 0, 0.34, 0.05).add(dot(0.07), C.sun, 0.28, 0.68, 0.05),
    (q) => void [0.16, 0.3, 0.44].forEach((h, i) => q.flat(0.18, h, [c, C.red, C.purple][i]!, -0.28 + i * 0.27, 0.28 + h / 2, 0.04)),
  ];
  return ([[-0.8, 0.0, C.page, 0.1], [0.05, 0.3, C.sky, -0.04], [0.88, 0.1, C.peach, -0.13]] as const).map(([x, dy, k, roll], i) => ({
    build: () => {
      const q = new Parts().add(sheet(1.2, 2.0, 0.06, 0.3), k, 0, 0, 0);
      inside[i]!(q);
      return i === 1 ? q.append(tickBadge(0.33)(), 0, -0.2, 0.06) : q;
    },
    pose: (o, { near, done, t }) => void at(o, x, 1.42 + dy + near * 0.22 * Math.max(0, Math.sin(t * 2.2 - i * 1.4)) + (i === 1 ? 0.55 * pop(done) : 0), -0.86 + i * 0.12).rotation.set(0, 0, roll),
  }));
};

/** Out to the web: a globe that spins in its brass ring, a pointer that clicks it; done, a pin stands on it. */
export const url: ModelOf = (p, _c, f) => {
  const [Y, R] = [1.88, 1.36];
  p.add(lathe([[1.0, 0], [1.0, 0.14], [0.8, 0.2], [0.42, 0.3], [0.2, 0.42], [0.26, 0.5], [0.12, 0.62], [0, 0.62]], 10, C.woodShade), null, 0, 0, -0.5);
  p.add(new CylinderGeometry(1.03, 1.03, 0.06, 10), C.sun, 0, 0.14, -0.5);
  p.add(carve(new TorusGeometry(R, 0.085, 4, 16, Math.PI * 1.1), (q) => (Math.hypot(q.x, q.y) > R ? C.sun : C.brassShade)), null, 0, Y, -0.5, 0, 0, -Math.PI * 0.62);
  for (const s of [-1, 1]) p.add(ball(0.13, 0), C.sun, s * 0.4, Y + s * R * 0.955, -0.5).add(new CylinderGeometry(0.05, 0.05, 0.3, 5), C.iron, s * 0.37, Y + s * 1.17, -0.5, 0, 0, -0.3);
  for (let i = 0; i < 9; i++) {
    const a = -0.95 + i * 0.28;
    f.flat(0.035, i % 2 ? 0.08 : 0.13, C.woodShade, Math.cos(a) * R, Y + Math.sin(a) * R, -0.405, 0, 0, a + Math.PI / 2);
  }
  const cursor = [[0, 0], [0, -1.35], [0.32, -1.05], [0.53, -1.5], [0.76, -1.4], [0.56, -0.95], [0.98, -0.92]] as const;
  return [
    { build: () => new Parts().add(globe(1.16, 0x4ba3ff, C.green), null, 0, 0, 0), pose: (o, { near, t }) => void at(o, 0, Y, -0.5).rotation.set(0, near === 0 ? 0 : (t * 0.9) % (Math.PI * 2) * near, -0.3, 'ZYX') },
    {
      build: () => new Parts().add(poly(cursor, 0.18).scale(1.2, 1.2, 1), C.dark, -0.08, 0.13, -0.06).add(poly(cursor, 0.26), C.page, 0, 0, 0)
        // Where it touches: the three strokes of a click.
        .flat(0.07, 0.24, C.dark, -0.34, 0.12, 0, 0, 0, 1.1).flat(0.07, 0.24, C.dark, -0.2, 0.32, 0, 0, 0, 0.5).flat(0.07, 0.24, C.dark, 0.06, 0.4, 0, 0, 0, -0.1),
      pose: (o, { near, t }) => void at(o, 0.5, 1.72, 0.86 - near * 0.16 * hop(t, 0.9) ** 4).rotation.set(0, 0, 0.06),
    },
    prize(() => new Parts().add(new ConeGeometry(0.2, 0.48, 7).rotateX(Math.PI), C.red, 0, 0.24, 0).add(ball(0.24), C.red, 0, 0.57, 0).add(ball(0.1, 0), C.page, 0, 0.6, 0.18), -0.42, 2.67, 0.08),
  ];
};

/** A letter, sealed, with its stamp and address. */
const envelope = (w: number, h: number, colour: number): Parts =>
  new Parts().add(new BoxGeometry(w, h, 0.07), C.page, 0, 0, 0)
    .add(faces([[[-w / 2, -h / 2, 0], [0, h * 0.02, 0], [0, h * 0.02, 0], [-w / 2, h / 2, 0], C.cream], [[w / 2, h / 2, 0], [0, h * 0.02, 0], [0, h * 0.02, 0], [w / 2, -h / 2, 0], C.cream]]), null, 0, 0, 0.042)
    .add(poly([[-w / 2, h / 2], [w / 2, h / 2], [0, -h * 0.14]], 0.05), C.creamShade, 0, 0, 0.05).add(star(0.15, 0.06, 7, 0.86), C.red, 0, -h * 0.1, 0.09)
    .add(board(0.24, 0.28, 0.02, 0.03), colour, w / 2 - 0.2, -h / 2 + 0.2, 0.05);

/** Just a message, nothing to open: a letterbox with its flag up. The door drops and the letter looks out; read, the flag goes down. */
export const label: ModelOf = (p, c, f) => {
  const Y = 1.25;
  // A post on a stone foot, braced under the floor board.
  p.add(plank(0.32, 1.2, 0.32), null, 0, 0.6, -0.55).add(plank(1.1, 0.12, 1.9), null, 0, Y - 0.06, -0.58);
  for (const s of [-1, 1]) p.add(plank(0.14, 0.75, 0.14), null, 0, 0.92, -0.55 + s * 0.38, 0, s * 0.75);
  for (let i = 0; i < 5; i++) p.add(new BoxGeometry(0.4, 0.26, 0.3), [C.rock, C.stone, C.creamShade][i % 3]!, Math.cos(i * 1.26) * 0.36, 0.12, -0.55 + Math.sin(i * 1.26) * 0.36, i * 1.26, 0.1 * (i % 3) - 0.1);
  const arch = (k: number): (readonly [number, number])[] => [...Array.from({ length: 7 }, (_, i) => [Math.cos((i * Math.PI) / 6) * 0.86 * k, 0.72 + Math.sin((i * Math.PI) / 6) * 0.86 * k] as const), [-0.86 * k, 0.72 * (1 - k)], [0.86 * k, 0.72 * (1 - k)]];
  const wall = (k: number): ((q: Vector3, n: Vector3) => number) => (_, n) => tone(c, n.y > 0.8 ? 1.12 * k : n.y > 0.3 ? 0.98 * k : 0.84 * k);
  p.add(carve(poly(arch(1), 1.9), wall(1)), null, 0, Y, -0.6).add(poly(arch(0.86), 0.05), C.dark, 0, Y, 0.36);
  // Hoops pressed into the sheet metal, riveted down.
  for (const z of [-1.4, -0.6, 0.18]) p.add(new TorusGeometry(0.87, 0.045, 3, 8, Math.PI), C.page, 0, Y + 0.72, z);
  for (const s of [-1, 1]) for (const z of [-1.4, -0.6, 0.18]) p.box(0.05, 0.72, 0.09, C.page, s * 0.87, Y + 0.36, z);
  p.add(rod(0.13, 0.16, 7), C.sun, 0.92, Y + 0.8, -0.5, 0, 0, Math.PI / 2);
  for (const s of [-1, 1]) f.add(bar(0.05, 0.26, C.iron, 5).rotateZ(Math.PI / 2), null, s * 0.5, Y + 0.02, 0.44);
  return [
    {
      build: () => new Parts().add(carve(poly(arch(1), 0.1), wall(1.04)), null, 0, 0, 0).add(poly(arch(0.8), 0.05), tone(c, 0.8), 0, 0.09, 0.05).append(envelope(1.1, 0.72, c), 0, 0.72, 0.1).add(ball(0.09, 0), C.sun, 0, 1.36, 0.12),
      pose: (o, { near }) => void at(o, 0, Y, 0.44).rotation.set(near * 1.75, 0, 0),
    },
    {
      build: () => envelope(1.16, 0.76, c),
      pose: (o, { near, t }) => void at(o, 0, Y + 0.7 + near * 0.06 * Math.sin(t * 3), 0.1 + near * 0.75).rotation.set(-0.12 * near, 0, 0),
    },
    { build: () => new Parts().box(0.09, 1.3, 0.12, C.red, 0, 0.6, 0).add(poly([[0, 0], [0.75, 0], [0.6, 0.23], [0.75, 0.46], [0, 0.46]], 0.09), C.red, 0, 0.78, 0, -Math.PI / 2), pose: (o, { done }) => void at(o, 1.02, Y + 0.8, -0.5).rotation.set(span(done, 0, 0.7) * 1.57, 0, 0) },
  ];
};

/** A camp: a group of activities starts here. A sewn tent on lashed poles, a lamp lit inside; its door flaps lift; done, a star stands over it. */
export const subsection: ModelOf = (p, c, f) => {
  const [W, H, FRONT, BACK] = [1.7, 2.5, 0.3, -1.8];
  const edge = (u: number): number => W * (1 - u) - 0.2 * Math.sin(Math.PI * u);
  for (const s of [-1, 1]) {
    // The slopes: the ridge dips between its poles and the canvas hangs in towards the ground; beside the door the front wall and its sewn edge.
    p.add(cloth((v, u) => new Vector3(s * edge(u), 0.05 + (H - 0.14 * Math.sin(Math.PI * v)) * u, BACK + (FRONT + 0.16 - BACK) * v), 4, c, new Vector3(s, 0.6, 0).normalize()), null, 0, 0, 0);
    p.add(cloth((v, u) => new Vector3(s * (0.74 * (1 - u) + (edge(u) - 0.74 * (1 - u)) * v), 0.05 + H * 0.97 * u, FRONT), 2, c, new Vector3(0, 0, 1)), null, 0, 0, 0);
    p.add(cloth((v, u) => new Vector3(s * (edge(u) - 0.17 + 0.2 * v), 0.05 + H * u, FRONT + 0.05), 1, C.cream, new Vector3(0, 0, 1)), null, 0, 0, 0);
    // Crossed poles, front and back, and the guy ropes out to their pegs.
    for (const z of [FRONT + 0.14, BACK - 0.06]) p.add(pole(0.075, 3.3), null, s * 0.7, 1.42, z, 0, 0, s * 0.55);
    p.add(rope([[s * 0.1, 2.6, FRONT + 0.16], [s * 1.0, 1.5, 0.75], [s * 1.75, 0.3, 1.15]], 0.028, 4), C.rope, 0, 0, 0);
    p.add(pole(0.05, 0.6, 5, 0.075), null, s * 1.78, 0.2, 1.17, 0, 0.3, s * -0.25);
    // Bunting on the rope between two posts: folded cloth, each flag its own colour.
    const line = (t: number): Vector3 => new Vector3(s * (0.2 + 1.52 * t), 2.84 + 0.16 * t - 0.28 * Math.sin(Math.PI * t), 0.5);
    p.add(rope([0, 0.33, 0.66, 1].map((t) => line(t).toArray()), 0.03, 5), C.rope, 0, 0, 0);
    p.add(pole(0.065, 3.05, 6, 0.08), null, s * 1.72, 1.52, 0.5).add(ball(0.11, 0), C.sun, s * 1.72, 3.09, 0.5);
    lash(f, s * 1.72, 2.92, 0.5, 0.09, 2);
    for (let i = 0; i < 3; i++) {
      const [a, b] = [line(0.1 + i * 0.29), line(0.33 + i * 0.29)];
      const mid = a.clone().add(b).multiplyScalar(0.5);
      const [tip, fold] = [mid.clone().add(new Vector3(0, -0.42, 0.05)), mid.clone().add(new Vector3(0, 0, 0.09))].map((v) => v.toArray() as P3) as [P3, P3];
      const [l, r] = (s > 0 ? [a, b] : [b, a]).map((v) => v.toArray() as P3) as [P3, P3];
      const hex = [C.red, C.sun, C.green, C.orange, C.purple, C.teal][(s > 0 ? 3 : 0) + i]!;
      p.add(faces([[l, tip, fold, l, hex], [fold, tip, r, fold, tone(hex, 0.78)], [r, tip, l, r, tone(hex, 0.7)]]), null, 0, 0, 0);
    }
  }
  p.add(poly([[-W, 0], [W, 0], [0, H]], 0.04), tone(c, 0.7), 0, 0.05, BACK);
  // Lashing where the poles cross, the ridge pole through it.
  lash(p, 0, 2.57, FRONT + 0.14, 0.15);
  p.add(pole(0.06, 2.5).rotateX(Math.PI / 2), null, 0, 2.6, -0.75);
  // Inside: dark, a striped mat, and the lamp that says somebody is in.
  p.add(poly([[-0.74, 0], [0.74, 0], [0, 1.9]], 0.05), C.dark, 0, 0.05, 0.16);
  for (let i = 0; i < 4; i++) p.box(0.95, 0.06, 0.16, i % 2 ? C.cream : C.coral, 0, 0.06, 0.44 + i * 0.16);
  p.add(new ConeGeometry(0.17, 0.14, 6), C.iron, 0, 1.44, 0.38).add(rod(0.12, 0.26, 6), C.lamp, 0, 1.24, 0.38).add(rod(0.15, 0.06, 6), C.iron, 0, 1.09, 0.38);
  f.add(rope([[0, 1.75, 0.36], [0, 1.5, 0.37]], 0.02, 1), C.rope, 0, 0, 0);
  return [
    ...[-1, 1].map((s): Mover => ({
      // A door flap folded back in two creases, tied with a cord.
      build: () => {
        const [a, b, d, e]: P3[] = [[0, 1.75, 0], [s * 0.34, 0, 0.1], [s * 0.56, 0, 0.02], [s * 0.8, 0, 0.08]];
        const crease = (u: P3, v: P3, hex: number): [P3, P3, P3, P3, number] => (s > 0 ? [a!, u, v, a!, hex] : [a!, v, u, a!, hex]);
        return new Parts().add(faces([crease(b!, d!, C.page), crease(d!, e!, C.creamShade)]), null, 0, -1.75, 0).box(0.3, 0.07, 0.06, C.coral, s * 0.42, -1.08, 0.08);
      },
      pose: (o, { near }) => {
        at(o, s * 0.02, 1.8, 0.36).rotation.set(0, 0, s * near * 0.2);
        o.scale.x = 1 - near * 0.3;
      },
    })),
    prize(goldStar(0.42), 0, 3.0, 0.55),
  ];
};


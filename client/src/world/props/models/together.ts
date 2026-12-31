import { BoxGeometry, CircleGeometry, ConeGeometry, CylinderGeometry, DodecahedronGeometry, OctahedronGeometry, Shape, TorusGeometry, Vector3, type BufferGeometry } from 'three';
import { lathe } from '../../landmarks/shapes';
import { skin, tag } from '../../loft';
import { Surface } from '../../surfaces';
import type { Mover } from '../activity-prop';
import { bar, board, carve, dot, lash, nails, plank, pole, stone, tone, type P3 } from '../craft';
import { Parts } from '../parts';
import { arrow, ball, heart, jigsaw, letter, poly, PropColour as C, roundedPanel, solid, star, tube } from '../prop-shapes';
import { at, gem, goldStar, hop, pop, prize, size, span, tickBadge } from './motion';
import type { ModelOf } from './index';

/** A speech bubble w x h round the origin, its tail on the side `tail` (-1 left, 1 right), its face let in a shade lighter. */
function bubble(w: number, h: number, tail: number, colour: number, dots: number | null): Parts {
  const g = new Parts().add(roundedPanel(w, h, 0.34, h * 0.38, 0.06), tone(colour, 0.86), 0, 0, 0);
  g.add(poly([[-0.22, 0.1], [0.22, 0.1], [tail * 0.4, -0.42]], 0.26), tone(colour, 0.86), tail * w * 0.2, -h / 2, 0);
  g.add(board(w - 0.2, h - 0.2, 0.04, h * 0.24), colour, 0, 0, 0.165);
  if (dots !== null) for (const i of [-1, 0, 1]) g.add(new CylinderGeometry(0.125, 0.125, 0.08, 8).rotateX(Math.PI / 2), dots, i * w * 0.24, 0, 0.2);
  return g;
}

/** A tongue of flame `h` high that curls to one side. */
const tongue = (h: number, r: number, curl: number, colour: number): BufferGeometry =>
  tag(skin([[0, 0.55, 0], [0.24, 1, 0.1], [0.55, 0.62, -0.25], [0.8, 0.28, 0.35], [1, 0.02, 1]].map(([y, k, x]) => Array.from({ length: 5 }, (_, i) => {
    const a = (i / 5) * Math.PI * 2 + y! * 1.2;
    return new Vector3(Math.cos(a) * r * k! + x! * curl, y! * h, Math.sin(a) * r * k!);
  })), colour), Surface.metal);

/** A log to sit on: bark in ridges with moss on it, rings on its sawn ends, a stub where a branch was. */
function seat(p: Parts, f: Parts, x: number, z: number, yaw: number): void {
  const [len, r] = [1.4, 0.3];
  const ring = (q: number, k: number): Vector3[] => Array.from({ length: 10 }, (_, i) => new Vector3(q, Math.cos((i / 10) * Math.PI * 2) * r * k * (i % 2 ? 1 : 0.86), Math.sin((i / 10) * Math.PI * 2) * r * k * (i % 2 ? 1 : 0.86)));
  p.add(tag(skin([ring(-len / 2, 0.97), ring(-len * 0.1, 1.04), ring(len / 2, 0.95)], (q, n) => (n.y > 0.8 && q.x < 0 ? 0x7fa652 : Math.floor(Math.atan2(n.z, n.y) * 4 + 40) % 2 ? C.wood : C.woodShade)), Surface.wood), null, x, 0.29, z, yaw);
  for (const s of [-1, 1]) for (const [k, d, hex] of [[0.24, 0.01, C.peach], [0.16, 0.02, C.wood], [0.1, 0.03, C.sawn]] as const) {
    (k > 0.2 ? p : f).add(dot(k), hex, x + Math.cos(yaw) * s * (len / 2 + d), 0.29, z - Math.sin(yaw) * s * (len / 2 + d), yaw + (s * Math.PI) / 2);
  }
  p.add(pole(0.07, 0.24, 5, 0.1), null, x + Math.cos(yaw) * 0.25, 0.62, z - Math.sin(yaw) * 0.25, yaw, 0, 0.4);
}

/** Talk together: speech bubbles rising from a campfire. They bob in turn; done, one with a heart joins them. */
export const forum: ModelOf = (p, c, f) => {
  const Z = -0.55;
  for (const s of [-1, 1]) seat(p, f, s * 1.36, -0.3, -s * 1.2);
  // A hearth laid in two rounds of field stones, no two alike.
  for (const [n, r, y, k] of [[10, 0.8, 0.13, 0.2], [8, 0.66, 0.38, 0.17]] as const) for (let i = 0; i < n; i++) {
    const a = ((i + y * 2) / n) * Math.PI * 2;
    const q = k * (0.9 + ((i * 7) % 5) * 0.06);
    p.add(stone(q * 2.3, q * 1.5, q * 1.9, (i * 5 + n) % 3, 0.86), null, Math.cos(a) * r, y, Z + Math.sin(a) * r, -a + Math.PI / 2 + ((i * 3) % 4) * 0.08, ((i * 5) % 3) * 0.08 - 0.08, ((i * 7) % 4) * 0.06 - 0.09);
  }
  p.add(dot(0.62, 8), C.dark, 0, 0.42, Z, 0, -Math.PI / 2);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    p.add(pole(0.05, 0.95, 5, 0.09), null, Math.cos(a) * 0.26, 0.74, Z + Math.sin(a) * 0.26, -a, 0, 0.5);
  }
  const talk = (x: number, y: number, z: number, phase: number, build: () => Parts): Mover => ({ build, pose: (o, { near, t }) => void at(o, x, y + near * 0.12 * Math.sin(t * 2.6 + phase), z) });
  return [
    {
      build: () => {
        const g = new Parts();
        for (const [h, r, curl, k, x, z] of [[1.25, 0.4, 0.16, 0xf0602c, 0, -0.06], [0.95, 0.27, -0.18, C.orange, -0.22, 0.12], [1.02, 0.26, 0.14, C.orange, 0.2, 0.14], [0.85, 0.23, 0.1, C.sun, 0.02, 0.24], [0.56, 0.14, -0.08, C.lamp, -0.02, 0.38]] as const) g.add(tongue(h, r, curl, k), null, x, 0, z);
        for (const [x, y, z] of [[-0.42, 1.1, 0.2], [0.5, 1.2, 0.2], [0.34, 1.42, 0.1]] as const) g.add(new OctahedronGeometry(0.055), C.lamp, x, y, z);
        return g;
      },
      pose: (o, { near, t }) => void at(o, 0, 0.42, Z).scale.set(1, 1 + near * 0.16 * Math.sin(t * 7), 1),
    },
    talk(-0.82, 2.12, -0.75, 0, () => bubble(1.8, 1.02, 1, c, C.page)),
    talk(0.68, 2.92, -0.95, 2.2, () => bubble(1.95, 1.05, -1, C.page, c)),
    { build: () => bubble(1.05, 0.9, -1, C.red, null).add(heart(0.56, 0.1), C.page, 0, 0, 0.22), pose: (o, { done }) => size(at(o, 1.2, 1.82, -0.25), pop(span(done, 0.2, 0.9))) },
  ];
};

/** Build one thing together: a jigsaw wall, everyone's piece a part of one world. Its last piece tries to fit; done, it is in. */
export const wiki: ModelOf = (p, c, f) => {
  const [a, Z] = [1.4, -0.7];
  const [x0, x1, y0, y1] = [-a / 2, a / 2, 0.27 + a / 2, 0.27 + a * 1.5];
  // Thick cardboard with a painted face.
  const piece = (sides: readonly [number, number, number, number], k: number, draw: (q: Parts) => void): Parts => {
    const g = new Parts().add(jigsaw(a, sides, 0.3), 0xcfa779, 0, 0, -0.02).add(jigsaw(a, sides, 0.06), k, 0, 0, 0.16);
    draw(g);
    return g;
  };
  const on = (g: Parts, pts: readonly (readonly [number, number])[], k: number, z = 0.2): void => void g.add(poly(pts, 0.03), k, 0, 0, z);
  // Land with a house, the sea with a boat, the sun; the last one is the sky.
  p.append(piece([1, 1, 0, 0], C.green, (g) => {
    on(g, [[-0.7, -0.7], [0.7, -0.7], [0.7, -0.36], [0.1, -0.2], [-0.7, -0.42]], tone(C.green, 0.75));
    on(g, [[-0.42, -0.28], [0.06, -0.28], [0.06, 0.1], [-0.42, 0.1]], C.page, 0.21), on(g, [[-0.52, 0.08], [0.16, 0.08], [-0.18, 0.4]], C.red, 0.22), on(g, [[-0.25, -0.28], [-0.11, -0.28], [-0.11, -0.04], [-0.25, -0.04]], C.woodShade, 0.22);
  }), x0, y0, Z);
  p.append(piece([-1, 0, 0, -1], C.blue, (g) => {
    on(g, [[-0.7, -0.7], [0.7, -0.7], [0.7, -0.3], [0.45, -0.38], [0.2, -0.28], [-0.05, -0.38], [-0.3, -0.28], [-0.7, -0.38]], tone(C.blue, 0.72));
    on(g, [[-0.24, -0.2], [0.42, -0.2], [0.54, 0], [-0.36, 0]], C.woodShade, 0.21), on(g, [[0.08, 0.04], [0.08, 0.56], [0.46, 0.04]], C.page, 0.21), on(g, [[0.02, 0.04], [0.02, 0.42], [-0.22, 0.04]], C.creamShade, 0.21);
  }), x1, y0, Z);
  p.append(piece([0, -1, -1, 0], C.sun, (g) => {
    for (let i = 0; i < 8; i++) g.flat(0.09, 0.17, C.orange, -0.08 + Math.sin((i * Math.PI) / 4) * 0.43, 0.14 + Math.cos((i * Math.PI) / 4) * 0.43, 0.2, 0, 0, (-i * Math.PI) / 4);
    g.add(dot(0.3, 12), C.orange, -0.08, 0.14, 0.2).add(dot(0.24, 12), 0xffe28a, -0.08, 0.14, 0.21);
  }), x0, y1, Z);
  // What holds it: a slotted beam, a back board that shows where the last piece goes, two struts.
  p.add(plank(3.4, 0.3, 0.32), null, 0, 0.15, Z + 0.32).add(plank(3.4, 0.3, 0.3), null, 0, 0.15, Z - 0.34).add(plank(3.2, 0.1, 0.5), null, 0, 0.05, Z);
  p.add(new BoxGeometry(a * 1.5, a * 1.5, 0.08), C.creamShade, x1 - a * 0.25, y1 - a * 0.25, Z - 0.22);
  for (const s of [-1, 1]) p.add(plank(0.14, 2.7, 0.12), null, s * 1.0, 1.3, Z - 0.62, 0, 0.24);
  nails(f, [-1.5, -0.5, 0.5, 1.5].map((x) => [x, 0.15, Z + 0.48] as const), 0.055);
  return [
    {
      build: () => piece([0, 0, 1, 1], c, (g) => {
        for (const [x, y, r] of [[-0.12, 0.02, 0.19], [0.12, 0.1, 0.24], [0.34, 0.02, 0.17]] as const) g.add(dot(r, 9), C.page, x, y, 0.2 + r * 0.05);
        on(g, [[-0.22, -0.17], [0.44, -0.17], [0.5, 0], [-0.3, 0]], C.page, 0.2);
        for (const x of [-0.32, -0.14]) g.flat(0.18, 0.04, C.page, x - 0.03, 0.44, 0.2, 0, 0, 0.5).flat(0.18, 0.04, C.page, x + 0.11, 0.44, 0.2, 0, 0, -0.5);
      }),
      pose: (o, { near, done, t }) => {
        const out = 1 - Math.max(span(done, 0, 0.6), near * 0.55 * (0.5 - 0.5 * Math.cos(t * 2.2)));
        at(o, x1 + out * 0.46, y1 + out * 0.3, Z + out * 0.24).rotation.z = -out * 0.2;
      },
    },
    prize(goldStar(0.5, 0.26), 0, 0.27 + a, Z + 0.24),
  ];
};

const [APPLE, WING] = [C.red, C.purple];
/** What each letter stands for, small beside it: an apple, a butterfly, a cat. */
const PICTURE: Readonly<Record<'A' | 'B' | 'C', (g: Parts, z: number) => void>> = {
  A: (g, z) => void g.add(dot(0.15, 9), APPLE, 0, 0, z).add(dot(0.05, 6), tone(APPLE, 1.7), -0.06, 0.05, z + 0.01).flat(0.03, 0.13, C.woodShade, 0.01, 0.18, z, 0, 0, -0.2).flat(0.13, 0.07, C.green, 0.09, 0.2, z, 0, 0, 0.4),
  B: (g, z) => {
    for (const s of [-1, 1]) g.add(dot(0.12, 7), WING, s * 0.11, 0.07, z).add(dot(0.08, 6), C.pink, s * 0.09, -0.09, z).add(dot(0.05, 5), C.sun, s * 0.12, 0.08, z + 0.01);
    g.flat(0.05, 0.3, C.dark, 0, 0, z + 0.015);
  },
  C: (g, z) => {
    g.add(dot(0.16, 9), C.dark, 0, -0.02, z);
    for (const s of [-1, 1]) g.add(poly([[-0.07, 0], [0.07, 0], [s * 0.04, 0.15]], 0.01), C.dark, s * 0.1, 0.09, z).add(dot(0.035, 5), C.sun, s * 0.06, 0.02, z + 0.01);
    g.flat(0.05, 0.035, C.pink, 0, -0.06, z + 0.01);
  },
};

/** Words and what they mean: letter blocks. The top one turns over; done, it shows a star. */
export const glossary: ModelOf = (p, c) => {
  const s = 1.5;
  // A wooden block in a painted frame, the grain of its core on the sides.
  const block = (ch: 'A' | 'B' | 'C', k: number): Parts => {
    const g = new Parts().add(carve(new BoxGeometry(s * 0.95, s * 0.95, s * 0.95), (_, n) => (Math.abs(n.x) > 0.9 ? C.sawn : n.y > 0.5 ? C.wood : C.woodShade)), null, 0, 0, 0);
    for (const z of [-1, 1]) g.add(carve(roundedPanel(s, s, 0.2, 0.14, 0.05), (_, n) => (Math.abs(n.z) > 0.9 ? k : tone(k, 0.82))), null, 0, 0, z * s * 0.43).add(board(s * 0.82, s * 0.82, 0.05, 0.1), C.page, 0, 0, z * s * 0.495);
    for (const x of [-1, 1]) for (const [i, r] of [0.36, 0.3, 0.16, 0.1].entries()) g.add(dot(r, 9), i % 2 ? C.sawn : C.wood, x * (s * 0.476 + i * 0.004), 0, 0, (x * Math.PI) / 2);
    g.add(carve(letter(ch, 0.8, 0.12), (_, n) => (n.z > 0.9 ? k : tone(k, 0.7))), null, -0.16, 0.12, s * 0.54);
    const small = new Parts();
    PICTURE[ch](small, 0);
    return g.append(small, 0.36, -0.36, s * 0.535).flat(0.46, 0.06, C.ink, -0.24, -0.42, s * 0.53);
  };
  p.append(block('A', c), -0.82, s / 2, -0.7, 0.14).append(block('B', C.teal), 0.82, s / 2, -0.7, -0.1);
  return [{
    build: () => block('C', C.coral).add(gem(0.44, 0.22), null, 0, 0.1, -s * 0.52).flat(0.7, 0.06, C.ink, 0, -0.46, -s * 0.53, Math.PI),
    pose: (o, { near, done, t }) => {
      const k = (t * 0.45) % 1;
      const turn = near * (1 - done) * span(k, 0.1, 0.6);
      at(o, 0.02, s * 1.5 + 0.45 * (Math.sin(span(k, 0.1, 0.6) * Math.PI) * near * (1 - done) + Math.sin(span(done, 0, 1) * Math.PI)), -0.7).rotation.y = 0.06 + turn * Math.PI * 2 + span(done, 0, 1) * Math.PI;
    },
  }];
};

/** A collection everyone adds to: a museum shelf, one place still empty. Its last piece hops in front; done, it is in. */
export const data: ModelOf = (p, c, f) => {
  const [a, Y, Z] = [0.85, 0.22, -0.7];
  const W = 3 * a;
  // A cabinet of planks: its back, its shelves, a shingled roof with a little window.
  for (let i = 0; i < 7; i++) p.flat(W / 7 - 0.02, W + 0.1, [0x7a5a9c, 0x6d4f8e][i % 2]!, -W / 2 + ((i + 0.5) * W) / 7, Y + W / 2, -1.02);
  p.box(W + 0.1, W + 0.2, 0.05, 0x5c4279, 0, Y + W / 2, -1.06);
  for (let i = 0; i <= 3; i++) p.add(plank(W + 0.26, 0.12, 0.8), null, 0, Y + i * a, Z).add(plank(0.12, W, 0.76), null, (i - 1.5) * a, Y + W / 2, Z);
  for (const s of [-1, 1]) p.add(plank(0.26, 0.24, 0.9), null, s * 1.2, 0.12, Z);
  p.add(poly([[-1.5, 0], [1.5, 0], [0, 0.54]], 0.8), tone(c, 1.2), 0, Y + W + 0.05, Z).add(dot(0.15, 9), C.cream, 0, Y + W + 0.25, Z + 0.41).add(dot(0.11, 9), C.lamp, 0, Y + W + 0.25, Z + 0.42);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) p.add(new BoxGeometry(0.5, 0.07, 1.02), tone(c, i % 2 ? 0.72 : 0.95), s * (1.44 - i * 0.415), Y + W + 0.11 + i * 0.154, Z, 0, 0, -s * 0.44);
  for (let i = 0; i < 9; i++) if (i !== 4) f.flat(0.42, 0.1, C.page, ((i % 3) - 1) * a, Y + Math.floor(i / 3) * a, Z + 0.405).flat(0.28, 0.025, C.ink, ((i % 3) - 1) * a, Y + Math.floor(i / 3) * a, Z + 0.41);
  const put = (i: number, j: number, build: (g: Parts) => void): void => {
    const g = new Parts();
    build(g);
    p.append(g, (i - 1) * a, Y + 0.06 + j * a, -0.55);
  };
  put(0, 2, (g) => void ([[0, 0.34, 0.15, 0], [-0.17, 0.2, 0.1, 0.4], [0.17, 0.23, 0.11, -0.35]] as const).forEach(([x, h, r, roll]) => g.add(carve(new OctahedronGeometry(1).scale(r, h, r), (_, n) => tone(0x4fd6e0, n.x < 0 ? 0.8 : 1.1)), null, x, h * 0.9, 0, 0.4, 0, roll)));
  put(1, 2, (g) => {
    g.add(lathe([[0.14, 0], [0.2, 0.2], [0.23, 0.2], [0.23, 0.26], [0, 0.26]], 8, C.coral), null, 0, 0, 0).add(carve(lathe([[0.16, 0], [0.24, 0.16], [0.18, 0.36], [0, 0.43]], 10, C.green), (q) => tone(C.green, Math.floor((Math.atan2(q.z, q.x) / Math.PI) * 5 + 10) % 2 ? 0.78 : 1.08)), null, 0, 0.24, 0).add(new OctahedronGeometry(0.08), C.pink, 0, 0.69, 0);
  });
  put(2, 2, (g) => {
    g.add(lathe([[0.12, 0], [0.09, 0.2], [0.11, 0.34]], 7, C.page), null, 0, 0, 0).add(lathe([[0, 0.28], [0.3, 0.27], [0.26, 0.45], [0.14, 0.58], [0, 0.62]], 9, C.red), null, 0, 0, 0);
    for (const [x, y] of [[-0.13, 0.43], [0.09, 0.48], [0.18, 0.36]] as const) g.add(dot(0.05, 6), C.page, x, y, 0.27 - Math.abs(x) * 0.3, x, -0.6);
  });
  put(0, 1, (g) => void g.add(tube(Array.from({ length: 12 }, (_, i): P3 => [Math.cos(i * 0.85 - 1.9) * (0.27 - i * 0.02), 0.34 + Math.sin(i * 0.85 - 1.9) * (0.27 - i * 0.02), i * 0.012]), 0.085, 22, 4), C.pink, 0, 0, 0).add(dot(0.1, 6), C.peach, 0, 0.34, 0.13).add(poly([[-0.1, 0], [0.32, 0], [0.24, 0.1], [0, 0.12]], 0.2), C.peach, 0, 0, 0));
  put(2, 1, (g) => void g.add(heart(0.56, 0.16), tone(C.coral, 0.8), 0, 0.36, 0).add(heart(0.42, 0.24), C.coral, 0, 0.37, 0).add(plank(0.4, 0.08, 0.26), null, 0, 0.04, 0));
  put(0, 0, (g) => {
    g.box(0.54, 0.26, 0.36, C.orange, 0, 0.13, 0).add(poly([[-0.18, 0], [0.18, 0], [0.18, 0.08], [0.09, 0.17], [-0.09, 0.17], [-0.18, 0.08]], 0.54), tone(C.orange, 0.8), 0, 0.27, 0, Math.PI / 2);
    for (const s of [-1, 1]) g.box(0.07, 0.29, 0.38, C.woodShade, s * 0.19, 0.13, 0);
    g.box(0.12, 0.13, 0.03, C.sun, 0, 0.24, 0.19);
  });
  put(1, 0, (g) => {
    g.add(new DodecahedronGeometry(0.31, 0), C.rockShade, 0, 0.27, -0.04).add(dot(0.24, 8), 0x3e2a63, 0, 0.28, 0.23);
    for (const [x, y, k] of [[-0.09, 0.34, C.purple], [0.08, 0.36, 0xb58af0], [0, 0.22, C.purple], [0.13, 0.22, C.purple], [-0.13, 0.2, 0xb58af0]] as const) g.add(new OctahedronGeometry(0.085), k, x, y, 0.25, x * 3);
  });
  put(2, 0, (g) => void g.add(lathe([[0.12, 0], [0.26, 0.2], [0.22, 0.38], [0.1, 0.48], [0.16, 0.6], [0, 0.56]], 9, C.blue), null, 0, 0, 0).add(new CylinderGeometry(0.255, 0.265, 0.08, 9), C.page, 0, 0.24, 0));
  return [{
    build: () => new Parts().add(gem(0.4, 0.3), null, 0, 0, 0),
    pose: (o, { near, done, t }) => {
      const k = span(done, 0, 0.8);
      at(o, 1.5 * (1 - k), 0.62 + k * (Y + 1.47 * a - 0.62) + Math.sin(k * Math.PI) * 0.7 + near * (1 - k) * 0.35 * hop(t, 1), 0.45 - k * 0.93).rotation.y = near * (1 - k) * Math.sin(t * 2) * 0.6;
      size(o, 1.25 - 0.35 * k);
    },
  }];
};

/** Pick one way: three arrows on one post. They sway in turn; done, your pick is ticked. */
export const choice: ModelOf = (p, c, f) => {
  const Z = -0.65;
  p.add(pole(0.15, 3.2, 8, 0.2), null, 0, 1.6, Z).add(new ConeGeometry(0.27, 0.22, 8), C.woodShade, 0, 3.28, Z).add(ball(0.1, 0), C.sun, 0, 3.39, Z);
  // Heaped stones hold it up.
  for (const [n, r, y, q] of [[7, 0.5, 0.13, 0.36], [5, 0.33, 0.36, 0.3]] as const) for (let i = 0; i < n; i++) {
    const a = ((i + y) / n) * Math.PI * 2;
    p.add(stone(q * (0.95 + ((i * 3) % 4) * 0.08), q * 0.72, q, i + n, 0.84), null, Math.cos(a) * r, y, Z + Math.sin(a) * r, -a + Math.PI / 2, 0, ((i * 5) % 3) * 0.1 - 0.1);
  }
  const boards = ([[2.78, C.red, 1, 0.07], [2.0, C.teal, -1, -0.05], [1.22, c, 1, -0.06]] as const).map(([y, k, s, roll], i): Mover => {
    lash(i ? f : p, 0, y, Z, 0.19, 4);
    return {
      // A sawn board with a painted face, two lines on it and the nails that hold it.
      build: () => {
        const g = new Parts().add(arrow(2.3, 0.98, 0.14), C.woodShade, -0.4 * s, 0, 0, s > 0 ? 0 : Math.PI);
        g.add(arrow(2.08, 0.8, 0.12), C.page, -0.31 * s, 0, 0.04, s > 0 ? 0 : Math.PI).add(arrow(1.96, 0.7, 0.14), k, -0.25 * s, 0, 0.05, s > 0 ? 0 : Math.PI);
        g.flat(0.8, 0.08, C.page, s * 0.62, 0.08, 0.125).flat(0.52, 0.08, C.page, s * 0.48, -0.09, 0.125);
        for (const q of [-0.11, 0.11]) g.add(bar(0.045, 0.05, C.sun, 5).rotateX(Math.PI / 2), null, 0, q, 0.13);
        return g;
      },
      pose: (o, { near, t }) => void at(o, 0, y, -0.4).rotation.set(0, near * 0.28 * Math.max(0, Math.sin(t * 2.4 - i * 1.3)), roll),
    };
  });
  return [...boards, prize(tickBadge(0.45), -0.72, 3.0, -0.3)];
};

/** Say how it was: three faces to press. They nod in turn; done, a heart thanks you. */
export const feedback: ModelOf = (p, c, f) => {
  const Z = -0.65;
  // A console: a plank body with a painted top, a plate under each face.
  p.add(plank(3.6, 0.34, 0.95), null, 0, 0.17, Z).add(new BoxGeometry(3.7, 0.12, 1.05), c, 0, 0.4, Z).add(new BoxGeometry(3.5, 0.04, 0.85), tone(c, 1.3), 0, 0.47, Z);
  const heads = ([[-1.18, 1.5, C.red, -1], [0, 2.0, C.sun, 0], [1.18, 2.5, C.green, 1]] as const).map(([x, y, k, mood], i): Mover => {
    p.add(lathe([[0.3, 0], [0.3, 0.08], [0.17, 0.16], [0.13, 0.26], [0.1, 0.4]], 8, C.woodShade), null, x, 0.48, Z - 0.02).add(pole(0.09, y - 0.7, 7), null, x, 0.48 + (y - 0.7) / 2, Z - 0.02).add(new CylinderGeometry(0.15, 0.15, 0.09, 8), C.sun, x, y - 0.8, Z - 0.02);
    p.flat(0.62, 0.18, C.page, x, 0.19, Z + 0.485);
    for (let n = 0; n <= i; n++) f.add(star(0.07, 0.02), C.brassShade, x + (n - i / 2) * 0.17, 0.19, Z + 0.49);
    return {
      // A domed button in its ring, with eyes that shine, brows and a mouth.
      build: () => {
        const g = new Parts().add(lathe([[0, -0.12], [0.76, -0.12], [0.76, 0.06], [0.68, 0.12]], 16, tone(k, 0.66)).rotateX(Math.PI / 2), null, 0, 0, 0);
        g.add(lathe([[0.7, 0.04], [0.66, 0.14], [0.4, 0.2], [0, 0.22]], 16, k).rotateX(Math.PI / 2), null, 0, 0, 0);
        for (const s of [-1, 1]) {
          g.add(dot(0.1, 8).scale(1, 1.25, 1), C.dark, s * 0.24, 0.15, 0.24).add(dot(0.035, 5), C.page, s * 0.24 - 0.03, 0.2, 0.25);
          g.flat(0.2, 0.05, C.dark, s * 0.26, 0.37, 0.2, 0, 0, mood < 0 ? s * -0.45 : mood > 0 ? s * -0.25 : 0);
          if (mood > 0) g.add(dot(0.09, 7), tone(k, 1.5), s * 0.45, -0.06, 0.205);
        }
        return mood === 0 ? g.box(0.5, 0.08, 0.06, C.dark, 0, -0.24, 0.22) : g.add(new TorusGeometry(0.3, 0.05, 3, 8, Math.PI * 0.8), C.dark, 0, mood > 0 ? -0.05 : -0.46, 0.21, 0, 0, mood > 0 ? Math.PI * 1.1 : Math.PI * 0.1);
      },
      pose: (o, { near, t }) => {
        const k2 = near * Math.max(0, Math.sin(t * 2.4 - i * 1.2)) ** 2;
        at(o, x, y - k2 * 0.12, -0.55 + k2 * 0.1).rotation.x = k2 * 0.22;
        o.scale.setScalar(0.88);
      },
    };
  });
  return [...heads, prize(() => new Parts().add(heart(0.95, 0.16), tone(C.pink, 0.8), 0, 0, 0).add(heart(0.76, 0.28), C.pink, 0, 0.01, 0), -0.98, 2.82, -0.6)];
};

/** Meet live: a wall of faces under a dish. The dish looks round and a hand goes up; done, a tick on the wall. */
export const bigbluebuttonbn: ModelOf = (p, _c, f) => {
  const [Y, Z] = [1.5, -0.7];
  // The wall on its feet: a bezel, four people each in their own light.
  for (const s of [-1, 1]) p.add(plank(0.2, 1.0, 0.24), null, s * 1.1, 0.5, Z - 0.06).add(plank(0.34, 0.16, 1.1), null, s * 1.1, 0.08, Z);
  p.add(board(3.4, 2.15, 0.16, 0.16), C.rockShade, 0, Y, Z - 0.03).add(board(3.24, 1.99, 0.24, 0.12), C.dark, 0, Y, Z);
  const body = new Shape();
  body.absarc(0, 0, 0.3, 0, Math.PI, false);
  for (const [i, [x, y, bg, k, hair, top]] of ([[-0.77, 0.47, C.blue, 0xffe0c2, 0x3a2a24, C.sun], [0.77, 0.47, C.sun, 0x8a5636, C.dark, C.teal], [-0.77, -0.47, C.green, 0xffd9b8, 0xc8632e, C.purple], [0.77, -0.47, C.pink, 0x6b3f2a, 0x2b1a16, C.page]] as const).entries()) {
    const g = new Parts().add(board(1.42, 0.86, 0.05, 0.08), bg, 0, 0, 0).add(solid(body, 0.05, 5), top, 0, -0.41, 0.04);
    g.add(dot(0.22, 10), hair, 0, 0.12 + (i % 2 ? 0.03 : 0), 0.05);
    if (i % 3 === 0) for (const s of [-1, 1]) g.add(dot(0.09, 7), hair, s * 0.2, i ? 0.24 : -0.03, 0.05);
    g.add(dot(0.17, 10), k, 0, 0.06, 0.07).add(new CircleGeometry(0.18, 8, 0.25, Math.PI * 0.75), hair, 0, 0.09, 0.08);
    for (const s of [-1, 1]) g.flat(0.035, 0.05, C.dark, s * 0.07, 0.06, 0.085);
    g.flat(0.09, 0.025, C.red, 0, -0.03, 0.085);
    p.append(g, x, Y + y, Z + 0.14);
    const close = new Parts().flat(0.46, 0.1, C.dark, -0.42, -0.34, 0.08).flat(0.3, 0.035, C.page, -0.45, -0.34, 0.085).add(dot(0.05, 6), i === 1 ? C.red : C.green, 0.6, -0.33, 0.08);
    if (i % 3) close.add(new TorusGeometry(0.21, 0.025, 3, 8, Math.PI), C.page, 0, 0.09, 0.09).flat(0.07, 0.13, C.page, -0.2, 0.05, 0.095).flat(0.07, 0.13, C.page, 0.2, 0.05, 0.095);
    f.append(close, x, Y + y, Z + 0.14);
  }
  p.add(bar(0.07, 0.55, C.rock, 6), null, -0.7, 2.78, Z - 0.05).add(lathe([[0.22, 0], [0.2, 0.08], [0.1, 0.14]], 8, C.iron), null, -0.7, 2.56, Z - 0.05);
  p.add(board(1.1, 0.42, 0.16, 0.14), C.red, 0.95, 2.8, Z).add(board(0.98, 0.3, 0.18, 0.1), tone(C.red, 1.25), 0.95, 2.8, Z);
  for (const s of [-1, 1]) p.box(0.07, 0.12, 0.07, C.iron, 0.95 + s * 0.35, 2.56, Z);
  p.flat(0.32, 0.18, C.page, 1.02, 2.8, Z + 0.1).add(poly([[0, 0], [0.16, -0.09], [0.16, 0.09]], 0.02), C.page, 1.19, 2.8, Z + 0.1);
  return [
    { build: () => new Parts().add(dot(0.1, 9), C.lamp, 0, 0, 0), pose: (o, { near, t }) => size(at(o, 0.65, 2.8, Z + 0.105), 1 + near * 0.4 * Math.sin(t * 5)) },
    {
      build: () => {
        // Its bowl in two tones, so that it reads hollow, and the horn it listens with.
        const bowl = lathe([[0, 0.06], [0.24, 0.1], [0.44, 0.19], [0.6, 0.32], [0.65, 0.31], [0.4, 0.06], [0, -0.03]], 12, C.page, 0, 0, 0, false).rotateX(Math.PI / 2);
        const g = new Parts().add(carve(bowl, (m, n) => tone(C.page, n.z < 0 ? 0.6 : [0.62, 0.78, 0.92][Math.min(2, Math.floor(Math.hypot(m.x, m.y) / 0.2))]!)), null, 0, 0, 0);
        return g.add(bar(0.035, 0.6, C.iron, 5).rotateX(Math.PI / 2), null, 0, 0, 0.36).add(ball(0.11), C.red, 0, 0, 0.68);
      },
      pose: (o, { near, t }) => {
        at(o, -0.7, 2.83, Z).rotation.set(-0.5, 0.6 + near * 0.7 * Math.sin(t * 1.3), 0, 'YXZ');
        o.scale.setScalar(0.92);
      },
    },
    {
      // A raised hand in its sleeve.
      build: () => new Parts().add(board(0.17, 0.2, 0.05, 0.05), 0xffd9b8, 0, 0.32, 0).box(0.13, 0.22, 0.05, C.purple, 0, 0.12, 0).flat(0.03, 0.12, 0xffd9b8, -0.1, 0.32, 0, 0, 0, 0.5),
      pose: (o, { near, t }) => void at(o, -0.4, 0.68 + near * 0.16, Z + 0.24).rotation.set(0, 0, near * 0.4 * Math.sin(t * 6)),
    },
    prize(tickBadge(0.45), 1.42, 0.72, -0.35),
  ];
};

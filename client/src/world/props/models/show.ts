import { BoxGeometry, CylinderGeometry, Vector3 } from 'three';
import { alternate, gore, lathe } from '../../landmarks/shapes';
import type { Mover } from '../activity-prop';
import { bar, carve, cloth, dot, faces, nails, plank, pole, stitch, tone, type P3 } from '../craft';
import { Parts } from '../parts';
import { ball, poly, PropColour as C, question, slab, star } from '../prop-shapes';
import { at, gem, goldStar, hop, pop, prize, size, span } from './motion';
import type { ModelOf } from './index';

/** Show what you know: a quiz show buzzer under a golden question mark. It gets pressed; done, the question is a star. */
export const quiz: ModelOf = (p, c, f) => {
  const Z = -0.55;
  // A drum of framed panels on a skirting, a brass rim with bulbs all round.
  p.add(lathe([[1.6, 0], [1.6, 0.12], [1.46, 0.16]], 16, C.woodShade, 0, 0, 0, false), null, 0, 0, Z);
  p.add(alternate(lathe([[1.46, 0.14], [1.4, 0.7]], 16, C.cream, 0, 0, 0, false), c, gore(2)), null, 0, 0, Z);
  p.add(lathe([[1.4, 0], [1.56, 0.05], [1.56, 0.2], [1.24, 0.27], [1.2, 0.2], [0, 0.2]], 16, C.sun, 0, 0, 0, false), null, 0, 0.66, Z);
  for (let i = 0; i < 12; i++) p.add(dot(0.085, 7), C.lamp, Math.sin(((i - 5.5) * Math.PI) / 9) * 1.575, 0.785, Z + Math.cos(((i - 5.5) * Math.PI) / 9) * 1.575, ((i - 5.5) * Math.PI) / 9);
  for (let i = -3; i <= 3; i++) {
    const a = ((i + 0.5) * Math.PI) / 8;
    const [x, z] = [Math.sin(a) * 1.41, Z + Math.cos(a) * 1.41];
    const pale = (i + 16) % 2 === 0;
    f.flat(0.4, 0.035, pale ? C.creamShade : tone(c, 0.7), x, 0.62, z + 0.01, a).flat(0.4, 0.035, pale ? C.creamShade : tone(c, 0.7), x, 0.24, z + 0.03, a);
    f.add(star(0.12, 0.03), pale ? c : C.cream, x, 0.43, z + 0.02, a);
  }
  // The collar the button sits in, bolted down.
  p.add(bar(1.16, 0.14, C.iron, 14, 1.2), null, 0, 0.92, Z);
  for (let i = 0; i < 10; i++) f.add(bar(0.055, 0.05, C.sun, 5), null, Math.sin((i * Math.PI) / 5) * 1.07, 1.01, Z + Math.cos((i * Math.PI) / 5) * 1.07);
  return [
    {
      build: () => new Parts().add(lathe([[0.96, 0], [0.96, 0.16], [0.86, 0.3], [0.6, 0.42], [0, 0.48]], 16, c), null, 0, 0, 0).add(faces([[[-0.5, 0.33, 0.62], [-0.1, 0.33, 0.8], [-0.1, 0.43, 0.58], [-0.42, 0.43, 0.44], tone(c, 1.7)]]), null, 0, 0.015, 0),
      pose: (o, { near, t }) => void at(o, 0, 0.95 - near * 0.17 * hop(t, 0.7) ** 8, Z),
    },
    {
      build: () => {
        const g = new Parts();
        for (const q of question(1.95, 0.4)) g.add(carve(q, (_, n) => (Math.abs(n.z) > 0.9 ? C.sun : C.brassShade)), null, 0, 0, 0);
        for (const q of question(1.95, 0.47, 0.035)) g.add(q, 0xffe28a, 0, 0, 0);
        return g;
      },
      pose: (o, { near, done, t }) => {
        at(o, 0, 1.36 + near * 0.1 * hop(t, 0.7), Z).rotation.y = near * 0.35 * Math.sin(t * 2.2) + done * 5;
        size(o, 1 - span(done, 0.1, 0.5));
      },
    },
    prize(goldStar(0.96, 0.6), 0, 2.36, Z),
  ];
};

const RAMP = 0.42;
const LOOP = { r: 0.6, x: 0.5, y: 2.25 } as const;
/** The paper plane's way: up the ramp, once round, and off. */
function flight(k: number): { x: number; y: number; turn: number } {
  if (k <= 0.2) return { x: -0.05 + k * 5 * (LOOP.x + 0.05), y: 2.2 + k * 5 * (LOOP.y - 2.2), turn: RAMP };
  const a = RAMP + Math.min(1, (k - 0.2) / 0.62) * (Math.PI * 2 + 0.2);
  const x = LOOP.x + LOOP.r * (Math.sin(a) - Math.sin(RAMP));
  const y = LOOP.y - LOOP.r * (Math.cos(a) - Math.cos(RAMP));
  const off = Math.max(0, (k - 0.82) / 0.18) * 0.3;
  return { x: x + Math.cos(a) * off, y: y + Math.sin(a) * off, turn: a };
}

/** A sheet folded into a plane: ruled paper with its margin, the wings' undersides in shade. */
function paperPlane(c: number): Parts {
  const nose: P3 = [2.0, 0.05, 0];
  const keel: P3 = [-1.5, -0.42, 0];
  const g = new Parts();
  const on = (a: P3, b: P3, k: number, lift: number): P3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k + lift, a[2] + (b[2] - a[2]) * k];
  for (const s of [-1, 1]) {
    const root: P3 = [-1.5, 0.34, s * 0.16];
    const tip: P3 = [-1.5, 0.62, s * 1.35];
    g.add(carve(slab([nose, tip, root], 0.06), (_, n) => (n.y > 0 ? C.page : 0xcfd9ea)), null, 0, 0, 0);
    g.add(slab([nose, root, keel], 0.06), s > 0 ? c : C.creamShade, 0, 0, 0);
    // Its lines run across the wing, the red margin along the fold.
    const strip = (a: P3, b: P3, d: P3, e: P3, hex: number): void => void g.add(faces([s > 0 ? [a, b, d, e, hex] : [e, d, b, a, hex]]), null, 0, 0, 0);
    for (const k of [0.4, 0.58, 0.76, 0.94]) strip(on(nose, root, k, 0.045), on(nose, tip, k, 0.045), on(nose, tip, k + 0.022, 0.045), on(nose, root, k + 0.022, 0.045), C.sky);
    strip(on(nose, on(root, tip, 0.1, 0), 0.25, 0.05), on(nose, on(root, tip, 0.1, 0), 1, 0.05), on(nose, on(root, tip, 0.14, 0), 1, 0.05), on(nose, on(root, tip, 0.14, 0), 0.25, 0.05), C.red);
  }
  return g;
}

/** Send your work off: a paper plane on its launch ramp. It trembles to go; done, it flies a loop and hangs in the sky over its trail. */
export const assign: ModelOf = (p, c, f) => {
  // The deck: planks between two painted rails, an arrow of chevrons up it.
  const deck = new Parts();
  for (const i of [-1, 0, 1]) deck.add(plank(3.7, 0.12, 0.215), null, 0, 0, i * 0.235);
  for (const s of [-1, 1]) deck.add(new BoxGeometry(3.76, 0.22, 0.1), c, 0, 0.06, s * 0.41).add(new BoxGeometry(3.76, 0.05, 0.12), tone(c, 1.35), 0, 0.19, s * 0.41);
  for (const x of [-1.35, -0.75, -0.15, 0.45, 1.05]) for (const s of [-1, 1]) deck.flat(0.13, 0.42, C.sun, x, 0.068, s * 0.14, 0, -Math.PI / 2, s * 0.72);
  for (const s of [-1, 1]) deck.add(bar(0.1, 0.95, C.sun, 6).rotateX(Math.PI / 2), null, s * 1.86, 0.02, 0);
  p.append(deck, 0, 1.2, -0.6, 0, 0, RAMP);
  const bolts = new Parts();
  nails(bolts, [-1.7, -1.1, -0.5, 0.1, 0.7, 1.3, 1.7].map((x) => [x, 0.06, 0.46] as const), 0.045, C.sun);
  f.append(bolts, 0, 1.2, -0.6, 0, 0, RAMP);
  // The trestle under it, braced corner to corner.
  for (const [x, h] of [[-1.25, 0.56], [0.1, 1.17], [1.35, 1.72]] as const) {
    for (const s of [-1, 1]) p.add(plank(0.17, h, 0.17), null, x, h / 2, -0.6 + s * 0.36).add(plank(0.3, 0.1, 0.3), null, x, 0.05, -0.6 + s * 0.36);
    p.add(plank(0.13, 0.13, 0.9), null, x, h * 0.55, -0.6);
  }
  const brace = (x0: number, y0: number, x1: number, y1: number, z: number): void => void p.add(plank(Math.hypot(x1 - x0, y1 - y0), 0.11, 0.07), null, (x0 + x1) / 2, (y0 + y1) / 2, z, 0, 0, Math.atan2(y1 - y0, x1 - x0));
  brace(0.1, 0.2, 1.35, 1.5, -0.13), brace(0.1, 1.0, 1.35, 0.2, -0.1), brace(-1.25, 0.18, 0.1, 0.95, -0.13);
  nails(f, [[0.1, 0.2, -0.08], [1.35, 1.5, -0.08], [0.1, 1.0, -0.05], [1.35, 0.2, -0.05], [-1.25, 0.18, -0.08], [0.72, 0.85, -0.05]], 0.05);
  const trail = Array.from({ length: 13 }, (_, i) => 0.12 + i * 0.055);
  return [
    {
      build: () => paperPlane(c),
      pose: (o, { near, done, t }) => {
        const w = flight(done);
        const shake = near * (1 - span(done, 0, 0.05));
        at(o, w.x - shake * 0.16 * (0.5 - 0.5 * Math.cos(t * 2.6)), w.y - shake * 0.07 * (0.5 - 0.5 * Math.cos(t * 2.6)), -0.5 - done * 0.3).rotation.set(0.55, 0, w.turn + shake * 0.02 * Math.sin(t * 17), 'ZXY');
        size(o, 1 - 0.48 * span(done, 0, 0.6));
      },
    },
    ...trail.map((k): Mover => ({
      build: () => new Parts().add(dot(0.09, 7), C.page, 0, 0, 0),
      pose: (o, { done }) => size(at(o, flight(k).x, flight(k).y, -0.72), span(done, k + 0.12, k + 0.25)),
    })),
  ];
};

/** Give your classmates stars: a painting on its easel and three score paddles that go up. Done, it wears a rosette. */
export const workshop: ModelOf = (p, c, f) => {
  // The easel: three legs, a ledge on pegs, a crown bar.
  for (const s of [-1, 1]) p.add(plank(0.15, 3.35, 0.13), null, s * 0.78, 1.66, -1.0, 0, -0.08, s * 0.13).add(pole(0.06, 0.4, 5).rotateX(Math.PI / 2), null, s * 0.82, 1.42, -0.8);
  p.add(plank(0.15, 3.1, 0.13), null, 0, 1.5, -1.45, 0, 0.16).add(plank(2.4, 0.13, 0.3), null, 0, 1.5, -0.8).add(plank(1.2, 0.14, 0.12), null, 0, 3.32, -1.08);
  // The picture in its mitred frame.
  const [w, h] = [1.25, 0.88];
  const pic = new Parts().add(new BoxGeometry(2 * w, 2 * h, 0.1), C.woodShade, 0, 0, 0);
  const [i, j] = [w - 0.17, h - 0.17];
  const inner = ([[-i, -j], [i, -j], [i, j], [-i, j]] as const).map(([x, y]): P3 => [x, y, 0.07]);
  const outer = ([[-w, -h], [w, -h], [w, h], [-w, h]] as const).map(([x, y]): P3 => [x, y, 0.14]);
  pic.add(faces([0, 1, 2, 3].map((k) => [outer[k]!, outer[(k + 1) % 4]!, inner[(k + 1) % 4]!, inner[k]!, tone(C.sun, [1.1, 0.86, 0.72, 0.95][k]!)] as const)), null, 0, 0, 0);
  // What was painted: sun over the hills, a house with a lit window, its path and a tree.
  pic.flat(2 * i, 2 * j, C.sky, 0, 0, 0.055).flat(2 * i, 0.34, 0xcfeaf7, 0, -0.1, 0.058);
  pic.add(dot(0.2, 10), C.sun, -0.8, 0.42, 0.062);
  const hill = (pts: readonly (readonly [number, number])[], hex: number, z: number): void => void pic.add(poly(pts, 0.01), hex, 0, -j, z);
  hill([[-i, 0], [i, 0], [i, 0.66], [0.62, 0.78], [0.1, 0.5], [-i, 0.74]], 0x8fcf7e, 0.065);
  hill([[-i, 0], [i, 0], [i, 0.36], [0.35, 0.46], [-0.35, 0.36], [-i, 0.5]], C.green, 0.075);
  hill([[-0.36, 0], [0.12, 0], [-0.24, 0.42], [-0.4, 0.42]], C.cream, 0.085);
  hill([[-0.6, 0.38], [-0.08, 0.38], [-0.08, 0.78], [-0.6, 0.78]], C.page, 0.09);
  hill([[-0.7, 0.76], [0.02, 0.76], [-0.34, 1.1]], C.red, 0.1);
  hill([[-0.27, 0.38], [-0.15, 0.38], [-0.15, 0.62], [-0.27, 0.62]], C.woodShade, 0.1);
  hill([[-0.52, 0.52], [-0.38, 0.52], [-0.38, 0.66], [-0.52, 0.66]], C.lamp, 0.1);
  hill([[0.6, 0.34], [0.7, 0.34], [0.7, 0.62], [0.6, 0.62]], C.woodShade, 0.09);
  pic.add(dot(0.21, 7), 0x3f9450, 0.65, -j + 0.76, 0.1);
  p.append(pic, 0, 2.44, -0.84, 0, -0.08);
  // The jury's table under a sewn cloth, a jar of brushes and a palette on it.
  p.add(new BoxGeometry(3.4, 0.86, 0.4), tone(c, 0.72), 0, 0.45, -0.02).add(new BoxGeometry(3.6, 0.09, 0.66), C.cream, 0, 0.94, 0);
  p.add(cloth((v, u) => new Vector3(-1.78 + 3.56 * v, 0.06 + 0.86 * u, 0.33 + 0.05 * (1 - u) * Math.cos(v * Math.PI * 14)), 7, c, new Vector3(0, 0, 1), C.cream, 1), null, 0, 0, 0);
  stitch(f, [-1.76, 0.94, 0.34], [1.76, 0.94, 0.34], 22, c, 0.03);
  p.add(bar(0.13, 0.26, C.glass, 7, 0.11), null, -0.62, 1.1, 0.02);
  for (const [x, k, roll] of [[-0.68, C.red, 0.2], [-0.61, C.blue, -0.05], [-0.55, C.sun, -0.3]] as const) p.add(new CylinderGeometry(0.02, 0.02, 0.42, 4), C.wood, x, 1.32, 0.02, 0, 0, roll).add(ball(0.055, 0), k, x - Math.sin(roll) * 0.24, 1.55, 0.02);
  return [
    ...([[-1.25, C.coral], [0, C.teal], [1.25, C.purple]] as const).map(([x, k], n): Mover => ({
      build: () => new Parts().add(pole(0.07, 0.95, 6, 0.09), null, 0, -0.62, -0.02).add(bar(0.48, 0.13, k, 14, 0.48, 0.7).rotateX(Math.PI / 2), null, 0, 0, 0).add(dot(0.41, 14), tone(k, 1.25), 0, 0, 0.07).add(gem(0.35, 0.16), null, 0, 0, 0.08),
      pose: (o, { near, done, t }) => void at(o, x, 1.3 + 0.46 * Math.max(pop(span(done, n * 0.2, n * 0.2 + 0.4)), near * Math.max(0, Math.sin(t * 2.4 - n * 1.1))) * (n === 1 ? 0.35 : 1), 0.02).rotation.set(0, 0, -x * 0.12),
    })),
    prize(() => new Parts().add(poly([[-0.24, 0], [-0.02, 0], [-0.08, -0.7], [-0.2, -0.56], [-0.34, -0.66]], 0.05), C.blue, 0, 0, -0.05).add(poly([[0.24, 0], [0.02, 0], [0.08, -0.7], [0.2, -0.56], [0.34, -0.66]], 0.05), tone(C.blue, 0.75), 0, 0, -0.05).add(star(0.42, 0.08, 10, 0.82), C.blue, 0, 0, 0).add(dot(0.27, 10), C.page, 0, 0, 0.05).add(gem(0.2, 0.12), null, 0, 0, 0.06), 1.12, 3.05, -0.6),
  ];
};

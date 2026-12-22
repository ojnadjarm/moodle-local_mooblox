import { BoxGeometry, ConeGeometry, TorusGeometry } from 'three';
import { lathe } from '../../landmarks/shapes';
import type { Mover } from '../activity-prop';
import { Parts } from '../parts';
import { ball, globe, poly, PropColour as C, rod, roundedPanel, sheet, star, tube } from '../prop-shapes';
import { at, goldStar, hop, pop, prize, size, span, tickBadge } from './motion';
import type { ModelOf } from './index';

/** `n` lines of writing `w` wide from height `y` down, the last one short. */
export function lines(p: Parts, x: number, y: number, z: number, w: number, n: number, step: number, yaw = 0, colour: number = C.rockShade): Parts {
  for (let i = 0; i < n; i++) {
    const short = i === n - 1 ? 0.6 : 1;
    p.box(w * short, 0.09, 0.05, colour, x - (w * (1 - short) * Math.cos(yaw)) / 2, y - i * step, z + (w * (1 - short) * Math.sin(yaw)) / 2, yaw);
  }
  return p;
}

const OPEN = 0.32;
/** Read it chapter by chapter: a book as tall as a kid, its chapters on tabs. A page turns; the last one has a star. */
export const book: ModelOf = (p, c) => {
  for (const s of [-1, 1]) {
    const yaw = -s * OPEN;
    const out = (d: number, z: number): [number, number] => [s * (Math.cos(OPEN) * d - Math.sin(OPEN) * z), Math.sin(OPEN) * d + Math.cos(OPEN) * z - 0.75];
    const [cx, cz] = out(1.02, 0);
    p.add(roundedPanel(2.04, 3.3, 0.14, 0.1), c, cx, 1.75, cz, yaw);
    const [bx, bz] = out(0.95, 0.17);
    p.add(roundedPanel(1.82, 3.0, 0.24, 0.05), C.page, bx, 1.78, bz, yaw);
    if (s > 0) continue;
    const [x, z] = out(0.95, 0.32);
    p.add(roundedPanel(1.35, 1.2, 0.06, 0.12), C.sky, x, 2.42, z, yaw);
    const [vx, vz] = out(0.95, 0.35);
    p.add(poly([[-0.52, 0], [0.52, 0], [0.13, 0.7], [-0.13, 0.7]], 0.03), C.woodShade, vx, 1.88, vz, yaw);
    p.add(rod(0.17, 0.04, 10), C.red, vx, 2.68, vz, yaw, Math.PI / 2);
    lines(p, x, 1.48, z, 1.3, 3, 0.3, yaw);
  }
  [C.red, C.sun, C.green].forEach((k, i) => p.add(roundedPanel(0.5, 0.44, 0.1, 0.1), k, 2.0, 2.8 - i * 0.6, -0.02, -OPEN));
  p.add(poly([[-0.14, 0], [0.14, 0], [0.14, -0.9], [0, -0.72], [-0.14, -0.9]], 0.06), C.red, 0, 0.35, -0.42);
  return [{
    build: () => lines(new Parts().add(roundedPanel(1.7, 2.84, 0.05, 0.05, 0.01), C.page, 0.93, 0, 0), 0.93, 1.05, 0.04, 1.25, 6, 0.36).add(star(0.6, 0.06), C.sun, 0.93, 0, -0.05),
    pose: (o, { near, done, t }) => {
      const turned = Math.max(span(done, 0, 0.7), near * (1 - span(done, 0, 0.3)) * (0.5 - 0.5 * Math.cos(t * 1.7)) * 0.8);
      at(o, 0, 1.78, -0.38).rotation.y = -OPEN - turned * (Math.PI - OPEN * 2 - 0.06);
    },
  }];
};

/** One thing to read: a scroll, open. Reading glasses glide along its lines; a wax seal closes it. */
export const page: ModelOf = (p, c) => {
  p.add(new BoxGeometry(2.3, 3.0, 0.1), C.page, 0, 1.95, -0.6);
  for (const y of [0.42, 3.5]) {
    p.add(rod(0.27, 2.5, 12), C.cream, 0, y, -0.6, 0, 0, Math.PI / 2);
    p.add(rod(0.13, 3.1), C.wood, 0, y, -0.6, 0, 0, Math.PI / 2);
    for (const s of [-1, 1]) p.add(ball(0.23), C.sun, s * 1.62, y, -0.6);
  }
  p.box(1.5, 0.24, 0.08, c, 0, 2.92, -0.53);
  lines(p, 0, 2.48, -0.53, 1.75, 5, 0.32);
  return [
    {
      build: () => {
        const g = new Parts();
        for (const s of [-1, 1]) g.add(new TorusGeometry(0.36, 0.07, 6, 16), C.dark, s * 0.46, 0, 0).add(rod(0.33, 0.03, 14), C.glass, s * 0.46, 0, 0, 0, Math.PI / 2).box(0.07, 0.07, 0.62, C.dark, s * 0.82, 0.06, -0.3);
        return g.add(new TorusGeometry(0.12, 0.05, 5, 8, Math.PI), C.dark, 0, 0.03, 0);
      },
      pose: (o, { near, t }) => {
        const line = (t * 0.45) % 3;
        const u = line % 1;
        at(o, near * (u - 0.5) * 0.9, 3.86 + near * (2.36 - Math.floor(line) * 0.4 - 3.86), -0.1).rotation.x = -0.35 * (1 - near);
      },
    },
    prize(() => new Parts().add(poly([[-0.3, 0], [-0.05, 0], [-0.12, -0.75], [-0.24, -0.6], [-0.4, -0.7]], 0.05), C.red, 0, 0, -0.04).add(poly([[0.3, 0], [0.05, 0], [0.12, -0.75], [0.24, -0.6], [0.4, -0.7]], 0.05), C.red, 0, 0, -0.04).add(rod(0.42, 0.14, 11), C.red, 0, 0, 0, 0, Math.PI / 2).add(star(0.24, 0.08), C.sun, 0, 0, 0.09), 0.8, 0.98, -0.44),
  ];
};

/** A file to open: a sheet with its corner folded, held by a giant paper clip that slides; done, it is stamped. */
export const resource: ModelOf = (p, c) => {
  p.add(sheet(2.5, 3.5, 0.16, 0.75), C.page, 0, 1.85, -0.6, 0.12);
  p.add(poly([[0, 0], [0.75, 0], [0, 0.75]], 0.2), c, 0.52, 2.85, -0.62, 0.12);
  p.add(roundedPanel(1.8, 0.8, 0.08, 0.1), c, 0, 2.0, -0.49, 0.12);
  lines(p, 0, 1.32, -0.5, 1.8, 3, 0.32, 0.12);
  return [
    {
      build: () => new Parts().add(tube([[-0.18, 0.55, 0], [-0.18, -0.65, 0], [0, -0.85, 0], [0.18, -0.65, 0], [0.18, 0.72, 0], [-0.08, 1, 0], [-0.36, 0.72, 0], [-0.36, -0.35, 0]], 0.07, 36), C.red, 0, 0, 0),
      pose: (o, { near, t }) => void at(o, -0.55, 3.02 + near * 0.22 * Math.sin(t * 2.4), -0.36).rotation.set(0, 0.12, near * 0.08 * Math.sin(t * 2.4)),
    },
    prize(tickBadge(0.52), 0.68, 1.0, -0.3),
  ];
};

/** Watch: a clapperboard whose slate is the screen. It claps; done, the play button turns into a star. */
export const video: ModelOf = (p) => {
  const strip = (q: Parts): Parts => {
    for (let i = 0; i < 6; i++) q.add(poly([[0.06, -0.18], [0.61, -0.18], [0.49, 0.18], [-0.06, 0.18]], 0.32), i % 2 ? C.dark : C.page, i * 0.55 - 0.02, 0, 0);
    return q;
  };
  p.add(roundedPanel(3.4, 2.2, 0.3, 0.12), C.dark, 0, 1.3, -0.7);
  p.add(roundedPanel(3.0, 1.8, 0.08, 0.08), C.screen, 0, 1.3, -0.52);
  p.append(strip(new Parts()), -1.65, 2.6, -0.7);
  p.add(rod(0.2, 0.42, 10), C.sun, -1.55, 2.78, -0.7, 0, Math.PI / 2);
  return [
    { build: () => strip(new Parts()), pose: (o, { near, done, t }) => void at(o, -1.65, 2.98, -0.7).rotation.set(0, 0, 0.42 * (1 - done) * (1 - near * hop(t, 0.8) ** 6)) },
    { build: () => new Parts().add(roundedPanel(1.3, 0.94, 0.1, 0.24), C.red, 0, 0, 0).add(poly([[-0.18, -0.26], [0.28, 0], [-0.18, 0.26]], 0.08), C.page, 0, 0, 0.08), pose: (o, { near, done, t }) => size(at(o, 0, 1.3, -0.44), (1 - span(done, 0.1, 0.5)) * (1 + near * 0.06 * Math.sin(t * 4))) },
    prize(goldStar(0.72), 0, 1.28, -0.4),
  ];
};

/** Many files: an open folder. Its papers look out one after another; done, one comes up ticked. */
export const folder: ModelOf = (p, c) => {
  p.add(poly([[-1.65, 0], [1.65, 0], [1.65, 2.5], [0.1, 2.5], [-0.15, 2.85], [-1.4, 2.85], [-1.65, 2.6]], 0.16), 0xdb9f2c, 0, 0.05, -1.05);
  p.add(roundedPanel(3.4, 2.05, 0.16, 0.16), C.sun, 0, 1.0, -0.2, 0, 0.26);
  p.add(roundedPanel(1.4, 0.6, 0.06, 0.08), c, -0.7, 1.42, 0.04, 0, 0.26);
  return ([[-0.75, 0.12, C.page, 0.1], [0.05, 0.5, C.sky, -0.05], [0.85, 0.25, C.peach, -0.14]] as const).map(([x, dy, k, roll], i) => ({
    build: () => {
      const g = lines(new Parts().add(sheet(1.25, 2.6, 0.08, 0.35), k, 0, 0, 0), -0.05, 0.92, 0.06, 0.75, 2, 0.22);
      return i === 1 ? g.append(tickBadge(0.36)(), 0, -0.75, 0.06) : g;
    },
    pose: (o, { near, done, t }) => void at(o, x, 1.75 + dy + near * 0.3 * Math.max(0, Math.sin(t * 2.2 - i * 1.4)) + (i === 1 ? pop(done) : 0), -0.88 + i * 0.12).rotation.set(0, 0, roll),
  }));
};

/** Out to the web: a globe that spins, a pointer that clicks it; done, a pin stands on it. */
export const url: ModelOf = (p) => {
  p.add(lathe([[1.05, 0], [1.0, 0.2], [0.34, 0.36], [0.16, 0.75], [0, 0.78]], 14, C.woodShade), null, 0, 0, -0.5);
  p.add(new TorusGeometry(1.5, 0.09, 6, 22, Math.PI * 1.1), C.sun, 0, 2.12, -0.5, 0, 0, -Math.PI * 0.62);
  for (const s of [-1, 1]) p.add(ball(0.15), C.sun, s * 0.44, 2.12 + s * 1.44, -0.5);
  const cursor = [[0, 0], [0, -1.35], [0.32, -1.05], [0.53, -1.5], [0.76, -1.4], [0.56, -0.95], [0.98, -0.92]] as const;
  return [
    { build: () => new Parts().add(globe(1.28, 0x4ba3ff, C.green), null, 0, 0, 0), pose: (o, { near, t }) => void at(o, 0, 2.12, -0.5).rotation.set(0, near === 0 ? 0 : (t * 0.9) % (Math.PI * 2) * near, -0.3, 'ZYX') },
    { build: () => new Parts().add(poly(cursor, 0.18).scale(1.2, 1.2, 1), C.dark, -0.08, 0.13, -0.06).add(poly(cursor, 0.26), C.page, 0, 0, 0), pose: (o, { near, t }) => void at(o, 0.5, 1.84, 0.9 - near * 0.16 * hop(t, 0.9) ** 4).rotation.set(0, 0, 0.06) },
    prize(() => new Parts().add(new ConeGeometry(0.3, 0.75, 10).rotateX(Math.PI), C.red, 0, 0.36, 0).add(ball(0.36, 2), C.red, 0, 0.88, 0).add(ball(0.15), C.page, 0, 0.92, 0.27), -0.5, 3.18, -0.3),
  ];
};

/** A letter, sealed. */
const envelope = (w: number, h: number): Parts =>
  new Parts().box(w, h, 0.08, C.page, 0, 0, 0).add(poly([[-w / 2, h / 2], [w / 2, h / 2], [0, -h * 0.14]], 0.06), C.creamShade, 0, 0, 0.05).add(rod(0.14, 0.06, 10), C.red, 0, -h * 0.09, 0.1, 0, Math.PI / 2);

/** Just a message, nothing to open: a letterbox with its flag up. The door drops and the letter looks out; read, the flag goes down. */
export const label: ModelOf = (p, c) => {
  p.box(0.36, 1.5, 0.36, C.wood, 0, 0.75, -0.55).box(1.0, 0.14, 1.5, C.woodShade, 0, 1.52, -0.55);
  const shell = (d: number, k: number): Parts => {
    const q = new Parts();
    const arch = [...Array.from({ length: 9 }, (_, i): [number, number] => [Math.cos((i * Math.PI) / 8) * 0.95 * k, 0.75 + Math.sin((i * Math.PI) / 8) * 0.95 * k]), [-0.95 * k, 0.75 * (1 - k)], [0.95 * k, 0.75 * (1 - k)]] as [number, number][];
    return q.add(poly(arch, d), k < 1 ? C.dark : c, 0, 0, 0);
  };
  p.append(shell(2.1, 1), 0, 1.6, -0.6).append(shell(0.05, 0.86), 0, 1.6, 0.46);
  for (const z of [-1.3, 0.1]) p.add(new TorusGeometry(0.96, 0.05, 4, 12, Math.PI), C.page, 0, 2.35, z);
  p.add(ball(0.12), C.sun, 1.0, 2.35, -0.5);
  return [
    { build: () => shell(0.12, 1).append(envelope(1.2, 0.8), 0, 0.8, 0.08), pose: (o, { near }) => void at(o, 0, 1.6, 0.54).rotation.set(near * 1.75, 0, 0) },
    {
      build: () => envelope(1.3, 0.86),
      pose: (o, { near, t }) => void at(o, 0, 2.35 + near * 0.06 * Math.sin(t * 3), 0.2 + near * 0.75).rotation.set(-0.12 * near, 0, 0),
    },
    { build: () => new Parts().box(0.12, 1.5, 0.12, C.red, 0, 0.7, 0).box(0.12, 0.55, 0.8, C.red, 0, 1.2, 0.34), pose: (o, { done }) => void at(o, 1.06, 2.35, -0.5).rotation.set(span(done, 0, 0.7) * 1.57, 0, 0) },
  ];
};

/** A camp: a group of activities starts here. Its door flaps lift; done, a star stands over it. */
export const subsection: ModelOf = (p, c) => {
  p.add(poly([[-1.75, 0], [1.75, 0], [0, 2.75]], 2.1), c, 0, 0.05, -0.75);
  p.add(poly([[-0.72, 0], [0.72, 0], [0, 1.85]], 0.1), C.dark, 0, 0.05, 0.3);
  p.add(ball(0.22), C.orange, 0, 0.55, 0.36);
  for (const s of [-1, 1]) p.add(new BoxGeometry(0.13, 3.35, 0.13), C.woodShade, s * 0.86, 1.6, 0.36, 0, 0, s * 0.565);
  p.add(tube([[-1.75, 3.45, 0.42], [-0.7, 3.12, 0.42], [0, 3.06, 0.42], [0.7, 3.12, 0.42], [1.75, 3.45, 0.42]], 0.035, 12, 4), C.cream, 0, 0, 0);
  for (const s of [-1, 1]) p.add(rod(0.08, 3.5), C.woodShade, s * 1.75, 1.75, 0.42);
  for (let i = 0; i < 5; i++) p.add(poly([[-0.2, 0], [0.2, 0], [0, -0.42]], 0.05), [C.red, C.sun, C.green, C.orange, C.purple][i]!, -1.3 + i * 0.65, 3.32 - Math.sin((i / 4) * Math.PI) * 0.26, 0.44);
  return [
    ...[-1, 1].map((s): Mover => ({
      build: () => new Parts().add(poly([[0, 1.85], [0, 0], [s * 0.72, 0]], 0.06), C.page, 0, -1.85, 0),
      pose: (o, { near }) => {
        at(o, s * 0.02, 1.92, 0.44).rotation.set(0, 0, s * (0.08 + near * 0.42));
        o.scale.x = 1 - near * 0.45;
      },
    })),
    prize(goldStar(0.5), 0, 3.75, 0.1),
  ];
};

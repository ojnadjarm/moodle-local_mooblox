import { BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, TorusGeometry, Vector3 } from 'three';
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

/** Canvas between two edges given as `at(along, up)`: sewn from `panels` strips of two near tones, pale seams, a cream hem. */
function canvas(at: (v: number, u: number) => Vector3, panels: number, c: number, out: Vector3): BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const [a, b, n] = [new Vector3(), new Vector3(), new Vector3()];
  const quad = (q: readonly [Vector3, Vector3, Vector3, Vector3], hex: number, k = 1): void => {
    const [p0, p1, p2, p3] = n.crossVectors(a.subVectors(q[1], q[0]), b.subVectors(q[2], q[0])).dot(out) > 0 ? q : [q[3], q[2], q[1], q[0]];
    const t = new Color(hex).multiplyScalar(k);
    for (const p of [p0, p1, p2, p0, p2, p3]) pos.push(p.x, p.y, p.z), col.push(t.r, t.g, t.b);
  };
  const rows = 4;
  const lift = out.clone().multiplyScalar(0.025);
  const up = (p: Vector3): Vector3 => p.add(lift);
  for (let i = 0; i < panels; i++) for (let j = 0; j < rows; j++) {
    const [v0, v1, u0, u1] = [i / panels, (i + 1) / panels, j / rows, (j + 1) / rows];
    quad([at(v0, u0), at(v1, u0), at(v1, u1), at(v0, u1)], c, i % 2 ? 0.8 : 1.06);
    if (i) quad([up(at(v0 - 0.012, u0)), up(at(v0 + 0.012, u0)), up(at(v0 + 0.012, u1)), up(at(v0 - 0.012, u1))], C.cream);
  }
  for (let i = 0; i < panels * 2; i++) quad([up(at(i / panels / 2, 0)), up(at((i + 1) / panels / 2, 0)), up(at((i + 1) / panels / 2, 0.075)), up(at(i / panels / 2, 0.075))], C.cream, i % 2 ? 0.9 : 1);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
  g.computeVertexNormals();
  return g;
}

/** A camp: a group of activities starts here. Its door flaps lift; done, a star stands over it. */
export const subsection: ModelOf = (p, c) => {
  const [W, H, FRONT, BACK] = [1.7, 2.85, 0.3, -1.85];
  // The slopes: the ridge dips between its poles and the canvas hangs in towards the ground.
  for (const s of [-1, 1]) {
    const slope = (v: number, u: number): Vector3 => new Vector3(s * (W * (1 - u) - 0.2 * Math.sin(Math.PI * u)), 0.05 + (H - 0.16 * Math.sin(Math.PI * v)) * u, BACK + (FRONT + 0.16 - BACK) * v);
    p.add(canvas(slope, 4, c, new Vector3(s, 0.6, 0).normalize()), null, 0, 0, 0);
    // The front wall beside the door, and the cream edge that is sewn round it.
    const edge = (u: number): number => W * (1 - u) - 0.2 * Math.sin(Math.PI * u);
    p.add(canvas((v, u) => new Vector3(s * (0.74 * (1 - u) + (edge(u) - 0.74 * (1 - u)) * v), 0.05 + H * 0.97 * u, FRONT), 2, c, new Vector3(0, 0, 1)), null, 0, 0, 0);
    p.add(canvas((v, u) => new Vector3(s * (edge(u) - 0.17 + 0.2 * v), 0.05 + H * u, FRONT + 0.05), 1, C.cream, new Vector3(0, 0, 1)), null, 0, 0, 0);
    // Crossed poles, front and back, and the guy ropes out to their pegs.
    for (const z of [FRONT + 0.14, BACK - 0.06]) p.add(rod(0.075, 3.75, 7), C.wood, s * 0.72, 1.62, z, 0, 0, s * 0.5);
    p.add(tube([[s * 0.1, 2.95, FRONT + 0.16], [s * 1.0, 1.72, 0.75], [s * 1.75, 0.32, 1.15]], 0.028, 5, 4), C.cream, 0, 0, 0);
    p.add(rod(0.06, 0.6, 5), C.woodShade, s * 1.78, 0.2, 1.17, 0, 0.3, s * -0.25);
    // Bunting along the ropes that hold the poles up: folded cloth, each flag its own colour.
    const line = (t: number): Vector3 => new Vector3(s * (0.22 + 1.5 * t), 3.18 + 0.2 * t - 0.32 * Math.sin(Math.PI * t), 0.5);
    p.add(tube([0, 0.33, 0.66, 1].map((t) => line(t).toArray() as [number, number, number]), 0.03, 6, 4), C.cream, 0, 0, 0);
    p.add(rod(0.065, 3.5, 7), C.wood, s * 1.72, 1.75, 0.5).add(ball(0.12, 0), C.sun, s * 1.72, 3.52, 0.5);
    for (let i = 0; i < 3; i++) {
      const [a, b] = [line(0.1 + i * 0.29), line(0.33 + i * 0.29)];
      const tip = a.clone().add(b).multiplyScalar(0.5).add(new Vector3(0, -0.46, 0.05));
      const mid = a.clone().add(b).multiplyScalar(0.5).add(new Vector3(0, 0, 0.09));
      const hex = [C.red, C.sun, C.green, C.orange, C.purple, C.teal][(s > 0 ? 3 : 0) + i]!;
      for (const [u, v, k] of [[a, mid, 1], [mid, b, 0.78]] as const) {
        const flag = new BufferGeometry();
        flag.setAttribute('position', new BufferAttribute(new Float32Array([u, tip, v, u, v, tip].flatMap((q) => q.toArray())), 3));
        flag.computeVertexNormals();
        p.add(flag, new Color(hex).multiplyScalar(k).getHex(), 0, 0, 0);
      }
    }
  }
  p.add(poly([[-W, 0], [W, 0], [0, H]], 0.04), new Color(c).multiplyScalar(0.7).getHex(), 0, 0.05, BACK);
  // Lashing where the poles cross, the ridge pole through it.
  for (let i = 0; i < 3; i++) p.add(new TorusGeometry(0.15, 0.04, 4, 8), C.cream, 0, 2.86 + i * 0.075, FRONT + 0.14, 0, Math.PI / 2 - 0.12 + i * 0.12);
  p.add(rod(0.06, 2.6, 6), C.woodShade, 0, 2.92, -0.75, 0, Math.PI / 2);
  // Inside: dark, a striped mat, and the lamp that says somebody is in.
  p.add(poly([[-0.74, 0], [0.74, 0], [0, 2.1]], 0.05), C.dark, 0, 0.05, 0.16);
  for (let i = 0; i < 4; i++) p.box(0.95, 0.06, 0.16, i % 2 ? C.cream : C.coral, 0, 0.06, 0.44 + i * 0.16);
  p.add(tube([[0, 1.9, 0.36], [0, 1.62, 0.37]], 0.02, 1, 4), C.cream, 0, 0, 0);
  p.add(new CylinderGeometry(0.05, 0.17, 0.12, 6), C.iron, 0, 1.56, 0.38).add(rod(0.13, 0.26, 6), 0xffd76a, 0, 1.38, 0.38).add(rod(0.16, 0.06, 6), C.iron, 0, 1.22, 0.38);
  return [
    ...[-1, 1].map((s): Mover => ({
      // A door flap folded back in two creases, tied with a cord.
      build: () => {
        const g = new Parts();
        const [a, b, d, e] = [new Vector3(0, 1.95, 0), new Vector3(s * 0.34, 0, 0.1), new Vector3(s * 0.56, 0, 0.02), new Vector3(s * 0.8, 0, 0.08)];
        for (const [u, v, hex] of [[b, d, C.page], [d, e, C.creamShade]] as const) {
          const q = new BufferGeometry();
          const f = s > 0 ? [a, u, v] : [a, v, u];
          q.setAttribute('position', new BufferAttribute(new Float32Array(f.flatMap((x) => x.toArray())), 3));
          q.computeVertexNormals();
          g.add(q, hex, 0, -1.95, 0);
        }
        return g.box(0.3, 0.07, 0.06, C.coral, s * 0.42, -1.2, 0.08);
      },
      pose: (o, { near }) => {
        at(o, s * 0.02, 2.0, 0.36).rotation.set(0, 0, s * near * 0.2);
        o.scale.x = 1 - near * 0.3;
      },
    })),
    prize(goldStar(0.5), 0, 3.85, 0.1),
  ];
};

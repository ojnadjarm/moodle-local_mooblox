import { BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, DodecahedronGeometry, ExtrudeGeometry, Float32BufferAttribute, IcosahedronGeometry, OctahedronGeometry, Shape, SphereGeometry, TorusGeometry, type Mesh, type Object3D } from 'three';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import { playable } from '../../domain/media';
import type { Activity } from '../../domain/types';
import { alternate, gore, lathe } from '../landmarks/shapes';
import type { Plot } from '../layout';
import { Palette, PurposeColor } from '../palette';
import { Surface } from '../surfaces';
import { ActivityProp } from './activity-prop';
import { Parts } from './parts';
import { PropColour as C, roundedPanel } from './prop-shapes';
import type { Prop, PropContext, PropFactory } from './prop';
import { arrow, globe, jigsaw, letter, poly, question, sheet, solid, star, tube } from './rough-shapes';
import { SIGN_ASPECT } from './sign-painter';

const RED = 0xe5484d;
const GREEN = 0x5db761;
const GOLD = C.sun;
const SKY = 0x7dbdeb;
const DARK = 0x2b2f3a;
const ORANGE = 0xff9a3c;
const PURPLE = 0x8e5ad8;

/** Lean of the name plaque, so it reads from a kid's eye height. */
const PLAQUE_TILT = -0.8;

type Build = (p: Parts, colour: number) => void;

const ball = (r: number, detail = 1): BufferGeometry => new IcosahedronGeometry(r, detail);
const rod = (r: number, h: number, seg = 8): BufferGeometry => new CylinderGeometry(r, r, h, seg);

/** Lines of writing on a page `w` wide from height `y` down. */
function lines(p: Parts, x: number, y: number, z: number, w: number, n: number, step: number, yaw = 0, pitch = 0, colour: number = C.rockShade): void {
  for (let i = 0; i < n; i++) p.box(i === n - 1 ? w * 0.6 : w, 0.1, 0.05, colour, x - (i === n - 1 ? w * 0.2 : 0) * Math.cos(yaw), y - i * step, z + i * step * Math.sin(-pitch), yaw, pitch);
}

/** A person's head and shoulders, flat. */
function bust(p: Parts, x: number, y: number, z: number, s: number, colour: number): void {
  p.add(new CylinderGeometry(0.2 * s, 0.2 * s, 0.08, 10), colour, x, y + 0.2 * s, z, 0, Math.PI / 2);
  const b = new Shape();
  b.absarc(0, 0, 0.36 * s, 0, Math.PI, false);
  p.add(solid(b, 0.08, 6), colour, x, y - 0.32 * s, z);
}

/** A speech bubble w x h with its tail at the bottom, on the side `tail` (-1 left, 1 right). */
function bubble(p: Parts, x: number, y: number, z: number, w: number, h: number, tail: number, colour: number, dots: number): void {
  p.add(roundedPanel(w, h, 0.36, h * 0.38, 0.05), colour, x, y, z);
  p.add(poly([[-0.26, 0.1], [0.26, 0.1], [tail * 0.42, -0.5]], 0.3), colour, x + tail * w * 0.2, y - h / 2, z);
  for (const i of [-1, 0, 1]) p.add(ball(0.13), dots, x + i * w * 0.24, y, z + 0.17);
}

const BUILD: Record<string, Build> = {
  /** Read it chapter by chapter: a book as big as a house, its chapters on tabs. */
  book: (p, c) => {
    for (const s of [-1, 1]) {
      const yaw = -s * 0.32;
      const x = s * 0.92;
      p.add(new BoxGeometry(1.9, 3.1, 0.14), c, x, 1.75, -0.62, yaw, -0.1);
      p.add(new BoxGeometry(1.72, 2.84, 0.3), C.page, x * 0.97, 1.77, -0.44, yaw, -0.1);
      if (s > 0) lines(p, x, 2.75, -0.38, 1.2, 6, 0.36, yaw, -0.1);
      else {
        p.add(roundedPanel(1.25, 1.15, 0.06, 0.12), SKY, x, 2.35, -0.33, yaw, -0.1);
        p.add(poly([[-0.5, 0], [0.5, 0], [0.12, 0.72], [-0.12, 0.72]], 0.06), C.woodShade, x, 1.82, -0.24, yaw, -0.1);
        p.add(ball(0.17), RED, x, 2.62, -0.28);
        lines(p, x, 1.4, -0.2, 1.2, 3, 0.32, yaw, -0.1);
      }
    }
    [RED, GOLD, GREEN].forEach((k, i) => p.box(0.42, 0.42, 0.1, k, 1.95, 2.75 - i * 0.62, -0.2, -0.32));
    p.add(poly([[-0.14, 0], [0.14, 0], [0.14, -1.5], [0, -1.3], [-0.14, -1.5]], 0.06), RED, 0, 3.45, -0.42);
  },
  /** One thing to read: a scroll, open. */
  page: (p, c) => {
    p.add(new BoxGeometry(2.3, 2.9, 0.1), C.page, 0, 1.95, -0.6, 0, -0.06);
    for (const y of [0.45, 3.45]) {
      p.add(rod(0.28, 2.5, 10), C.cream, 0, y, -0.6, 0, 0, Math.PI / 2);
      p.add(rod(0.13, 3.1), C.wood, 0, y, -0.6, 0, 0, Math.PI / 2);
      for (const s of [-1, 1]) p.add(ball(0.24), GOLD, s * 1.62, y, -0.6);
    }
    p.box(1.5, 0.24, 0.08, c, 0, 2.85, -0.54);
    lines(p, 0, 2.4, -0.53, 1.75, 5, 0.32);
  },
  /** A file to open: a sheet with its corner folded, held by a giant paper clip. */
  resource: (p, c) => {
    p.add(sheet(2.5, 3.3, 0.16, 0.75), C.page, 0, 1.85, -0.6, 0.12, -0.08);
    p.add(poly([[0, 0], [0.75, 0], [0, 0.75]], 0.2), c, 0.47, 2.72, -0.5, 0.12, -0.08);
    p.add(roundedPanel(1.7, 0.75, 0.08, 0.1), c, -0.02, 1.95, -0.48, 0.12, -0.08);
    lines(p, -0.02, 1.3, -0.44, 1.7, 3, 0.32, 0.12);
    p.add(tube([[-0.18, 0.55, 0], [-0.18, -0.65, 0], [0, -0.85, 0], [0.18, -0.65, 0], [0.18, 0.72, 0], [-0.08, 1, 0], [-0.36, 0.72, 0], [-0.36, -0.35, 0]], 0.065, 48), RED, -0.55, 3.05, -0.36, 0.12, -0.08);
  },
  /** Watch: a clapperboard whose slate is the screen. */
  video: (p) => {
    p.add(roundedPanel(3.3, 2.1, 0.3, 0.12), DARK, 0, 1.4, -0.7);
    p.add(roundedPanel(3.0, 1.8, 0.08, 0.08), C.screen, 0, 1.4, -0.52);
    p.add(roundedPanel(1.25, 0.9, 0.1, 0.24), RED, 0, 1.4, -0.45);
    p.add(poly([[-0.18, -0.26], [0.28, 0], [-0.18, 0.26]], 0.08), C.page, 0, 1.4, -0.37);
    for (const [roll, y] of [[0, 2.64], [0.36, 2.98]] as const) {
      const at = (d: number): [number, number] => [-1.65 + Math.cos(roll) * d, y + Math.sin(roll) * d];
      for (let i = 0; i < 6; i++) {
        const [x, yy] = at(0.275 + i * 0.55);
        p.add(new BoxGeometry(0.55, 0.36, 0.32), i % 2 ? DARK : C.page, x, yy, -0.7, 0, 0, roll);
      }
    }
    p.add(rod(0.2, 0.42, 10), GOLD, -1.55, 2.82, -0.7, 0, Math.PI / 2);
  },
  /** Many files: an open folder, papers sticking out. */
  folder: (p, c) => {
    p.add(poly([[-1.65, 0], [1.65, 0], [1.65, 2.5], [0.1, 2.5], [-0.15, 2.85], [-1.4, 2.85], [-1.65, 2.6]], 0.16), 0xd49a2a, 0, 0.2, -1.05);
    [[-0.75, 0.12, C.page, 0.1], [0.05, 0.5, SKY, -0.05], [0.85, 0.25, 0xffc9b5, -0.14]].forEach(([x, dy, k, roll], i) => {
      p.add(sheet(1.25, 2.6, 0.08, 0.35), k!, x!, 1.85 + dy!, -0.88 + i * 0.12, 0, 0, roll!);
      for (let n = 0; n < 2; n++) p.add(new BoxGeometry(0.75, 0.09, 0.05), C.rockShade, x! - 0.05, 2.72 + dy! - n * 0.24, -0.82 + i * 0.12, 0, 0, roll!);
    });
    p.add(roundedPanel(3.4, 2.05, 0.16, 0.16), GOLD, 0, 1.12, -0.2, 0, 0.3);
    p.add(roundedPanel(1.3, 0.55, 0.06, 0.08), c, -0.75, 1.55, 0.02, 0, 0.3);
  },
  /** Out to the web: a globe you can spin, a pointer on it. */
  url: (p) => {
    p.add(lathe([[1.0, 0], [0.95, 0.18], [0.3, 0.34], [0.16, 0.75], [0, 0.78]], 12, C.woodShade), null, 0, 0, -0.5);
    p.add(globe(1.28, 0x4ba3ff, GREEN), null, 0, 2.12, -0.5, 0.2, 0, -0.3);
    p.add(new TorusGeometry(1.5, 0.09, 6, 22, Math.PI * 1.1), GOLD, 0, 2.12, -0.5, 0, 0, -Math.PI * 0.62);
    for (const s of [-1, 1]) p.add(ball(0.15), GOLD, s * 0.44, 2.12 + s * 1.44, -0.5);
    const cursor = [[0, 0], [0, -1.35], [0.32, -1.05], [0.53, -1.5], [0.76, -1.4], [0.56, -0.95], [0.98, -0.92]] as const;
    p.add(poly(cursor, 0.2).scale(1.2, 1.2, 1), DARK, 0.42, 1.98, 0.86, 0, 0, 0.06);
    p.add(poly(cursor, 0.26), C.page, 0.5, 1.84, 0.88, 0, 0, 0.06);
  },
  /** Show what you know: a quiz show buzzer under a golden question mark. */
  quiz: (p, c) => {
    p.add(alternate(lathe([[1.5, 0], [1.42, 0.75]], 16, C.cream, 0, 0, 0, false), c, gore(2)), null, 0, 0, -0.55);
    p.add(lathe([[1.42, 0], [1.55, 0.06], [1.55, 0.2], [1.2, 0.28], [0, 0.28]], 16, GOLD), null, 0, 0.72, -0.55);
    p.add(lathe([[1.08, 0], [1.05, 0.22], [0.82, 0.5], [0.45, 0.66], [0, 0.7]], 16, c), null, 0, 0.98, -0.55);
    for (const g of question(2.5, 0.42)) p.add(g, GOLD, 0, 1.78, -0.55);
  },
  /** Send your work off: a paper plane on its launch ramp. */
  assign: (p, c) => {
    const a = 0.42;
    p.add(new BoxGeometry(3.7, 0.16, 0.7), C.wood, 0, 1.32, -0.6, 0, 0, a);
    for (const s of [-1, 1]) p.add(new BoxGeometry(3.7, 0.2, 0.1), C.woodShade, 0, 1.44, -0.6 + s * 0.36, 0, 0, a);
    for (const [x, h] of [[-1.2, 0.75], [0.1, 1.3], [1.35, 1.85]] as const) for (const s of [-1, 1]) p.box(0.16, h, 0.16, C.woodShade, x, h / 2, -0.6 + s * 0.3);
    const t = (x: number, y: number, z: number): [number, number, number] => [x, y, z];
    const nose = t(2.0, 0.05, 0);
    const keel = t(-1.5, -0.42, 0);
    for (const s of [-1, 1]) {
      const wing = t(-1.5, 0.62, s * 1.35);
      const root = t(-1.5, 0.34, s * 0.16);
      p.add(slab([nose, wing, root], 0.07), C.page, 0.1, 2.45, -0.5, 0, 0.6, a);
      p.add(slab([nose, root, keel], 0.07), s > 0 ? c : C.creamShade, 0.1, 2.45, -0.5, 0, 0.6, a);
    }
    for (let i = 0; i < 3; i++) p.add(ball(0.26 - i * 0.05), C.page, -1.75 - i * 0.12, 0.95 - i * 0.32, -0.6 + (i % 2) * 0.25);
  },
  /** Look closely at a classmate's work: a magnifying glass over a poster, a star to give. */
  workshop: (p, c) => {
    for (const [x, k, yaw] of [[-0.95, SKY, 0.25], [0.95, 0xffc9b5, -0.25]] as const) {
      p.add(roundedPanel(1.6, 2.1, 0.12, 0.08), C.wood, x, 1.55, -1.1, yaw, -0.1);
      p.add(roundedPanel(1.36, 1.84, 0.06, 0.04), k, x, 1.55, -1.02, yaw, -0.1);
    }
    p.add(new TorusGeometry(1.08, 0.17, 8, 22), c, 0.05, 2.75, -0.35);
    p.add(new CylinderGeometry(1.05, 1.05, 0.08, 20), C.glass, 0.05, 2.75, -0.37, 0, Math.PI / 2);
    p.add(star(0.72, 0.18), GOLD, 0.05, 2.72, -0.26);
    p.add(new CylinderGeometry(0.17, 0.22, 1.75, 10), C.woodShade, -1.05, 1.02, -0.3, 0, 0, -0.62);
  },
  /** Climb it step by step: stairs winding up a tower to a flag. */
  lesson: (p, c) => {
    p.add(rod(0.42, 3.0, 10), C.cream, 0, 1.5, -0.55);
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI * 0.15 + i * 0.74;
      p.add(new BoxGeometry(1.25, 0.26 + i * 0.012, 0.78), i % 2 ? C.page : c, Math.cos(a) * 0.95, 0.2 + i * 0.3, -0.55 + Math.sin(a) * 0.95, -a);
    }
    p.add(lathe([[0.75, 0], [0.75, 0.16], [0, 0.18]], 10, GOLD), null, 0, 3.0, -0.55);
    p.add(rod(0.07, 1.5), C.woodShade, 0, 3.9, -0.55);
    p.add(poly([[0, 0], [1.25, -0.4], [0, -0.8]], 0.08), RED, 0.04, 4.6, -0.55);
    p.add(ball(0.14), GOLD, 0, 4.7, -0.55);
  },
  /** Play it: an arcade machine. */
  h5pactivity: (p, c) => {
    const side = [[0.75, 0], [0.75, 1.15], [0.95, 1.35], [0.9, 1.5], [0.35, 1.75], [0.12, 2.75], [0.55, 2.9], [0.55, 3.5], [-0.75, 3.5], [-0.75, 0]] as const;
    p.add(poly(side, 1.7), C.screen, 0, 0, -0.65, -Math.PI / 2);
    for (const s of [-1, 1]) p.add(poly(side.map(([x, y]) => [x * 1.06, y * 1.015] as const), 0.14), c, s * 0.92, 0, -0.65, -Math.PI / 2);
    p.add(roundedPanel(1.6, 0.5, 0.08, 0.08), GOLD, 0, 3.2, -0.08);
    p.add(star(0.2, 0.08), c, 0, 3.2, -0.02);
    p.add(new BoxGeometry(1.45, 0.95, 0.06), 0x7ff0d8, 0, 2.27, -0.37, 0, -0.23);
    for (const [x, y] of [[-0.3, 0.24], [0.3, 0.24], [-0.3, 0], [0, 0.12], [0.3, 0], [0, -0.12], [-0.45, -0.24], [0.45, -0.24]] as const) p.add(new BoxGeometry(0.17, 0.15, 0.07), c, x, 2.29 + y, -0.33 - y * 0.23, 0, -0.23);
    p.add(rod(0.05, 0.42), C.iron, -0.42, 1.85, 0.1, 0, 0.25);
    p.add(ball(0.19), RED, -0.42, 2.08, 0.16);
    for (const [i, k] of [GOLD, GREEN, RED].entries()) p.add(rod(0.12, 0.12, 10), k, 0.12 + i * 0.29, 1.68, 0.06, 0, 0.42);
  },
  /** A whole lesson that comes in a box: a crate opened, a small world jumping out. */
  scorm: (p, c) => {
    p.box(2.6, 1.45, 1.7, C.wood, 0, 0.75, -0.6);
    for (const y of [0.2, 0.75, 1.3]) p.box(2.72, 0.16, 1.82, C.woodShade, 0, y, -0.6);
    for (const x of [-0.75, 0.75]) p.box(0.3, 1.56, 1.9, c, x, 0.77, -0.6);
    p.add(new BoxGeometry(2.7, 0.18, 1.7), C.wood, 0, 2.15, -1.62, 0, -1.15);
    for (const x of [-0.75, 0.75]) p.add(new BoxGeometry(0.3, 0.24, 1.74), c, x, 2.15, -1.62, 0, -1.15);
    p.add(ball(0.55, 2), ORANGE, 0.15, 2.95, -0.6);
    p.add(new TorusGeometry(0.88, 0.08, 5, 20).scale(1, 1, 0.4), GOLD, 0.15, 2.95, -0.6, 0.2, 1.2);
    p.add(rod(0.06, 1.0), C.iron, 0.15, 1.95, -0.6);
    p.add(star(0.42, 0.14), GOLD, -0.95, 2.3, -0.4, 0, 0, 0.2);
    p.add(rod(0.05, 0.7), C.iron, -0.95, 1.7, -0.45);
    p.add(roundedPanel(0.6, 0.78, 0.18, 0.05), 0x2f7fe0, 1.0, 1.95, -0.45, -0.2, 0, -0.25);
  },
  /** Talk together: speech bubbles rising from a campfire. */
  forum: (p, c) => {
    for (const [x, z, yaw] of [[-1.35, -0.35, 1.2], [1.35, -0.35, -1.2]] as const) p.add(rod(0.24, 1.35, 8).rotateZ(Math.PI / 2), C.woodShade, x, 0.26, z, yaw);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      p.add(new DodecahedronGeometry(0.2, 0), C.rock, Math.cos(a) * 0.62, 0.12, -0.55 + Math.sin(a) * 0.62);
    }
    for (const [x, h, r, k] of [[0, 1.15, 0.42, RED], [0.16, 0.85, 0.3, ORANGE], [-0.16, 0.7, 0.26, GOLD]] as const) p.add(new ConeGeometry(r, h, 7), k, x, 0.1 + h / 2, -0.55 + (k === RED ? 0 : 0.2));
    bubble(p, -0.62, 2.15, -0.65, 1.9, 1.2, 1, c, C.page);
    bubble(p, 0.62, 3.35, -0.85, 2.1, 1.3, -1, C.page, c);
  },
  /** Build one thing together: a jigsaw wall, the last piece going in. */
  wiki: (p, c) => {
    const a = 1.6;
    const [x0, x1, y0, y1] = [-a / 2, a / 2, 0.25 + a / 2, 0.25 + a * 1.5];
    p.add(jigsaw(a, [1, 1, 0, 0], 0.34), GREEN, x0, y0, -0.7);
    p.add(jigsaw(a, [-1, 0, 0, -1], 0.34), 0x2f7fe0, x1, y0, -0.7);
    p.add(jigsaw(a, [0, -1, -1, 0], 0.34), GOLD, x0, y1, -0.7);
    p.add(jigsaw(a, [0, 0, 1, 1], 0.34), c, x1 + 0.38, y1 + 0.62, -0.62, 0, 0, -0.28);
    p.box(3.4, 0.25, 0.7, C.cream, 0, 0.13, -0.7);
  },
  /** Words and what they mean: letter blocks. */
  glossary: (p, c) => {
    const s = 1.5;
    for (const [ch, x, y, yaw, k] of [['A', -0.82, 0, 0.14, c], ['B', 0.82, 0, -0.1, C.teal], ['C', 0.02, s, 0.06, C.coral]] as const) {
      p.add(roundedPanel(s, s, s, 0.12, 0.08), k, x, y + s / 2, -0.7, yaw);
      p.add(roundedPanel(s * 0.84, s * 0.84, 0.08, 0.1), C.page, x + Math.sin(yaw) * s * 0.5, y + s / 2, -0.7 + Math.cos(yaw) * s * 0.5, yaw);
      p.add(letter(ch, 0.92, 0.12), k, x + Math.sin(yaw) * s * 0.55, y + s / 2, -0.7 + Math.cos(yaw) * s * 0.55, yaw);
    }
  },
  /** A collection everyone adds to: a museum shelf, one place still empty. */
  data: (p, c) => {
    const a = 1.05;
    p.box(3 * a + 0.2, 3 * a + 0.2, 0.12, 0x6b4a86, 0, 0.3 + 1.5 * a, -1.05);
    for (let i = 0; i <= 3; i++) {
      p.box(3 * a + 0.3, 0.14, 0.8, C.wood, 0, 0.25 + i * a, -0.7);
      p.box(0.14, 3 * a, 0.8, C.wood, (i - 1.5) * a, 0.28 + 1.5 * a, -0.7);
    }
    p.add(poly([[-1.85, 0], [1.85, 0], [0, 0.75]], 0.95), c, 0, 0.32 + 3 * a, -0.7);
    const at = (i: number, j: number): [number, number, number] => [(i - 1) * a, 0.3 + (j + 0.45) * a, -0.55];
    const put = (g: BufferGeometry, k: number, i: number, j: number, roll = 0): void => void p.add(g, k, ...at(i, j), 0, 0, roll);
    put(new OctahedronGeometry(0.34), 0x4fd6e0, 0, 2);
    put(star(0.4, 0.2), GOLD, 1, 2);
    put(new ConeGeometry(0.32, 0.62, 7), RED, 2, 2);
    put(ball(0.33), GREEN, 0, 1);
    put(new TorusGeometry(0.24, 0.1, 6, 12), 0xff7fb6, 2, 1);
    put(new BoxGeometry(0.46, 0.46, 0.4), ORANGE, 0, 0, 0.3);
    put(new DodecahedronGeometry(0.33, 0), PURPLE, 1, 0);
    put(new CylinderGeometry(0.16, 0.34, 0.62, 6), 0x2f7fe0, 2, 0);
  },
  /** Pick one way: three arrows on one post. */
  choice: (p, c) => {
    p.add(new CylinderGeometry(0.17, 0.22, 4.0, 10), C.woodShade, 0, 2.0, -0.65);
    p.add(ball(0.28), GOLD, 0, 4.15, -0.65);
    p.add(arrow(2.15, 1.05, 0.26), RED, -0.35, 3.4, -0.42, 0, 0, 0.1);
    p.add(arrow(2.15, 1.05, 0.26).rotateZ(Math.PI), C.teal, 0.35, 2.45, -0.4, 0, 0, 0.06);
    p.add(arrow(2.15, 1.05, 0.26), c, -0.35, 1.5, -0.38, 0, 0, -0.07);
    for (const [x, y] of [[0, 3.42], [0, 2.45], [0, 1.48]] as const) p.add(ball(0.1), C.page, x, y, -0.24);
  },
  /** Say how it was: three faces to press. */
  feedback: (p) => {
    p.box(3.5, 0.4, 1.0, C.cream, 0, 0.2, -0.65);
    ([[-1.18, 1.6, RED, -1], [0, 2.15, GOLD, 0], [1.18, 2.7, GREEN, 1]] as const).forEach(([x, y, k, mood]) => {
      p.add(rod(0.12, y - 0.3), C.woodShade, x, y / 2, -0.7);
      p.add(rod(0.72, 0.3, 18), k, x, y, -0.6, 0, Math.PI / 2);
      for (const s of [-1, 1]) p.add(ball(0.1), DARK, x + s * 0.24, y + 0.18, -0.44);
      if (mood === 0) p.box(0.56, 0.1, 0.08, DARK, x, y - 0.24, -0.44);
      else p.add(new TorusGeometry(0.33, 0.055, 5, 10, Math.PI * 0.8), DARK, x, y - (mood > 0 ? 0.04 : 0.48), -0.44, 0, 0, mood > 0 ? Math.PI * 1.1 : Math.PI * 0.1);
    });
  },
  /** Meet live: a wall of faces, a dish on top, a red live lamp. */
  bigbluebuttonbn: (p) => {
    for (const s of [-1, 1]) p.box(0.2, 1.0, 0.3, C.woodShade, s * 1.1, 0.5, -0.7);
    p.add(roundedPanel(3.4, 2.4, 0.26, 0.16), DARK, 0, 1.95, -0.7);
    [[-0.78, 2.47, 0x4ba3ff, C.page], [0.78, 2.47, GOLD, 0x8a5636], [-0.78, 1.42, GREEN, 0xffe0c2], [0.78, 1.42, 0xff7fb6, 0x6b3f2a]].forEach(([x, y, bg, skin]) => {
      p.add(roundedPanel(1.42, 0.94, 0.08, 0.1), bg!, x!, y!, -0.53);
      bust(p, x!, y! - 0.02, -0.46, 0.95, skin!);
    });
    p.add(rod(0.08, 0.6), C.iron, -0.6, 3.4, -0.75);
    p.add(new SphereGeometry(0.85, 12, 4, 0, Math.PI * 2, 0, Math.PI * 0.36).scale(1, 0.7, 1), C.page, -0.55, 4.0, -0.95, 0.5, -2.1 + Math.PI);
    p.add(new CylinderGeometry(0.7, 0.05, 0.42, 12, 1, true).scale(-1, 1, 1), C.creamShade, -0.42, 3.95, -0.6, 0.5, 1.1);
    p.add(rod(0.05, 0.7), C.iron, -0.28, 4.05, -0.35, 0.5, 1.1);
    p.add(ball(0.13), RED, -0.15, 4.2, -0.08);
    p.add(roundedPanel(1.05, 0.46, 0.2, 0.2), RED, 0.95, 3.42, -0.7);
    p.add(ball(0.12), C.page, 0.62, 3.42, -0.58);
    p.box(0.5, 0.1, 0.06, C.page, 1.08, 3.42, -0.58);
  },
  /** Plug in a machine from outside: a plug going into its socket. */
  lti: (p, c) => {
    p.box(0.95, 3.0, 1.1, C.cream, 1.2, 1.5, -0.65);
    p.add(roundedPanel(1.25, 1.25, 1.35, 0.2), c, 1.15, 2.15, -0.65);
    for (const s of [-1, 1]) p.box(0.1, 0.18, 0.3, DARK, 0.5, 2.15 + s * 0.24, -0.65);
    p.add(poly([[0.05, 0.75], [-0.35, -0.05], [-0.03, -0.05], [-0.12, -0.7], [0.36, 0.15], [0.03, 0.15], [0.3, 0.75]], 0.24), GOLD, 1.2, 3.65, -0.65);
    p.add(new CylinderGeometry(0.62, 0.42, 1.0, 12), DARK, -0.55, 2.15, -0.65, 0, 0, -Math.PI / 2);
    p.add(rod(0.68, 0.18, 12), c, -0.08, 2.15, -0.65, 0, 0, Math.PI / 2);
    for (const s of [-1, 1]) p.box(0.55, 0.14, 0.24, GOLD, 0.22, 2.15 + s * 0.24, -0.65);
    p.add(tube([[-1.0, 2.15, -0.65], [-1.55, 2.05, -0.65], [-1.75, 1.3, -0.55], [-1.35, 0.6, -0.3], [-1.6, 0.14, 0], [-0.9, 0.12, 0.3]], 0.13, 26, 7), DARK, 0, 0, 0);
  },
  /** A set of pages tied together: books in a strap. */
  imscp: (p, c) => {
    let y = 0.05;
    [[2.8, C.teal], [2.6, GOLD], [2.7, c], [2.4, C.coral], [2.5, 0x2f7fe0]].forEach(([w, k], i) => {
      const x = i % 2 ? 0.08 : -0.05;
      p.box(w!, 0.52, 1.6, k!, x, y + 0.26, -0.65);
      p.box(w! - 0.18, 0.34, 1.62, C.page, x + 0.12, y + 0.26, -0.62);
      y += 0.52;
    });
    p.box(0.36, y + 0.12, 1.78, C.woodShade, 0.35, (y + 0.12) / 2, -0.65);
    p.add(new TorusGeometry(0.42, 0.11, 6, 12, Math.PI), C.woodShade, 0.35, y + 0.08, -0.65);
    p.add(roundedPanel(0.95, 0.65, 0.08, 0.1), C.page, -0.55, 1.35, 0.26, 0, 0, 0.12);
    lines(p, -0.55, 1.47, 0.32, 0.6, 2, 0.22);
  },
  /** A camp: a group of activities starts here. */
  subsection: (p, c) => {
    p.add(poly([[-1.75, 0], [1.75, 0], [0, 2.75]], 2.1), c, 0, 0.05, -0.75);
    p.add(poly([[-0.72, 0], [0.72, 0], [0, 1.85]], 0.1), DARK, 0, 0.05, 0.32);
    for (const s of [-1, 1]) p.add(poly([[0, 1.85], [s * 0.72, 0], [s * 1.12, 0]], 0.08), C.page, 0, 0.05, 0.4);
    for (const s of [-1, 1]) p.add(new BoxGeometry(0.13, 3.35, 0.13), C.woodShade, s * 0.86, 1.6, 0.34, 0, 0, s * 0.565);
    p.add(tube([[-1.75, 3.35, 0.42], [-0.7, 2.98, 0.42], [0, 2.9, 0.42], [0.7, 2.98, 0.42], [1.75, 3.35, 0.42]], 0.035, 12, 4), C.cream, 0, 0, 0);
    for (const s of [-1, 1]) p.add(rod(0.07, 3.4), C.woodShade, s * 1.75, 1.7, 0.42);
    for (let i = 0; i < 5; i++) p.add(poly([[-0.2, 0], [0.2, 0], [0, -0.42]], 0.05), [RED, GOLD, GREEN, ORANGE, PURPLE][i]!, -1.3 + i * 0.65, 3.2 - Math.sin((i / 4) * Math.PI) * 0.28, 0.44);
  },
  /** Just a message, nothing to open: a bottle washed ashore. */
  label: (p) => {
    p.add(new SphereGeometry(1.3, 12, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.15, 0.32, 0.85), 0xf7e2ae, 0, 0, -0.5);
    const t = -0.42;
    const at = (d: number, x = 0): [number, number] => [0.0 + Math.sin(-t) * d + Math.cos(t) * x - 0.35, 0.3 + Math.cos(t) * d + Math.sin(t) * x];
    p.add(lathe([[0, 0], [0.55, 0.02], [0.62, 0.2], [0.62, 1.25], [0.5, 1.5], [0.24, 1.75], [0.22, 2.15], [0.3, 2.17], [0.3, 2.3], [0, 2.3]], 12, 0x9fe0cf), null, at(0)[0], at(0)[1], -0.5, 0, 0, t);
    p.add(rod(0.19, 0.36), C.wood, ...at(2.42), -0.5, 0, 0, t);
    p.add(roundedPanel(0.78, 1.02, 0.1, 0.06), C.page, ...at(0.74), 0.1, 0, 0, t);
    for (let i = 0; i < 3; i++) p.add(new BoxGeometry(0.5, 0.09, 0.05), RED, ...at(1.02 - i * 0.26), 0.17, 0, 0, t);
  },
};

/** A sheet of paper: a triangle in space, `d` thick. */
function slab(v: readonly (readonly [number, number, number])[], d: number): BufferGeometry {
  const at = (i: number, s: number): number[] => [v[i]![0], v[i]![1] + (s * d) / 2, v[i]![2]];
  const faces = [[0, 1, 2], [2, 1, 0]].flatMap((f) => [1, -1].flatMap((s) => f.flatMap((i) => at(i, s))));
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(faces, 3));
  g.computeVertexNormals();
  return g;
}

/** What a plugin's purpose puts at the foot of its medal, so the kind still reads. */
const FOOT: Record<string, Build> = {
  content: (p, c) => void p.box(0.9, 0.24, 0.6, c, 0, 0.12, 0).box(0.8, 0.22, 0.55, C.page, 0.05, 0.35, 0, 0.2),
  assessment: (p, c) => void p.add(lathe([[0.42, 0], [0.4, 0.2], [0, 0.22]], 12, C.cream), null, 0, 0, 0).add(new SphereGeometry(0.32, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2), c, 0, 0.2, 0),
  communication: (p, c) => bubble(p, 0, 0.55, 0, 0.9, 0.6, -1, c, C.page),
  collaboration: (p, c) => void p.add(jigsaw(0.55, [0, 1, 0, 0], 0.2), c, -0.28, 0.32, 0).add(jigsaw(0.55, [0, 0, 0, -1], 0.2), C.teal, 0.36, 0.34, 0.05, 0, 0, -0.12),
  interactivecontent: (p, c) => void p.box(0.8, 0.24, 0.6, c, 0, 0.12, 0).add(rod(0.05, 0.5), C.iron, 0, 0.45, 0).add(ball(0.17), RED, 0, 0.75, 0),
};

/** Any activity with no prop of its own: its own icon as a big coin in a stone ring, coloured by its purpose. */
function medal(p: Parts, colour: number, purpose: string): void {
  p.add(lathe([[1.15, 0], [1.1, 0.3], [0.8, 0.42], [0.7, 0.75], [0, 0.78]], 10, C.cream, 0, 0, 0, false), null, 0, 0, -0.65);
  p.add(new TorusGeometry(1.55, 0.2, 6, 20), C.cream, 0, 2.35, -0.65);
  for (let i = 0; i < 4; i++) p.add(new OctahedronGeometry(0.27), GOLD, Math.cos((i * Math.PI) / 2) * 1.55, 2.35 + Math.sin((i * Math.PI) / 2) * 1.55, -0.6);
  p.add(rod(1.22, 0.34, 24), purpose === 'administration' ? C.teal : colour, 0, 2.35, -0.65, COIN_YAW, Math.PI / 2);
  p.add(new TorusGeometry(1.22, 0.1, 5, 24), C.page, 0, 2.35, -0.65, COIN_YAW);
  for (const s of [-1, 1]) {
    const foot = new Parts();
    FOOT[purpose]?.(foot, colour);
    p.append(foot, s * 1.35, 0.05);
  }
}
const COIN_YAW = 0.16;

/** An svg icon as a solid relief `size` wide, centred, facing +z. */
async function relief(url: string, size: number, depth: number): Promise<BufferGeometry[]> {
  const { paths } = new SVGLoader().parse(await (await fetch(url)).text());
  const k = size / 24;
  return paths.flatMap((path) => SVGLoader.createShapes(path)).map((s) => {
    const g = new ExtrudeGeometry(s, { depth: depth / k, bevelEnabled: false, curveSegments: 4 }).toNonIndexed();
    g.translate(-12, -12, 0).rotateX(Math.PI).scale(k, k, k);
    return g;
  });
}

/** Painted surfaces only where they mean something: planks on wood, stone on rock, all else smooth. */
function plain(root: Object3D): void {
  const wood = [C.wood, C.woodShade].map((k) => new Color(k));
  const rock = [C.rock, C.rockShade].map((k) => new Color(k));
  root.traverse((o) => {
    const g = (o as Mesh).geometry as BufferGeometry | undefined;
    const col = g?.getAttribute('color');
    if (!g || !col) return;
    const is = (list: Color[], i: number): boolean => list.some((c) => Math.abs(c.r - col.getX(i)) + Math.abs(c.g - col.getY(i)) + Math.abs(c.b - col.getZ(i)) < 0.01);
    g.setAttribute('surface', new BufferAttribute(Float32Array.from({ length: col.count }, (_, i) => (is(wood, i) ? Surface.wood : is(rock, i) ? Surface.rock : Surface.metal)), 1));
  });
}

/** The prop kind of an activity: a video is its own kind, whatever brings it. */
const kind = (a: Activity): string => (playable(a) !== null ? 'video' : a.modname);

/** One prop per activity kind (`BUILD`), its name on a low plaque in front so the shape is what stands up; the medal for any other. */
export class RoughPropFactory implements PropFactory {
  readonly key = 'rough';

  accepts(): boolean {
    return true;
  }

  create(a: Activity, plot: Plot, ctx: PropContext): Prop {
    const colour = PurposeColor[a.purpose] ?? Palette.pink;
    const body = new Parts();
    const build = BUILD[kind(a)];
    if (build) build(body, colour);
    else medal(body, colour, a.purpose);
    const [w, h] = [0.74 * SIGN_ASPECT, 0.74];
    body.add(roundedPanel(w + 0.2, h + 0.2, 0.14, 0.14), colour, 0, 0.36, 1.6, 0, PLAQUE_TILT);
    const prop = new ActivityProp(this.key, a, plot, ctx, {
      body,
      sign: { x: 0, y: 0.36 + 0.078 * Math.sin(-PLAQUE_TILT), z: 1.6 + 0.078 * Math.cos(PLAQUE_TILT), w, h, tilt: PLAQUE_TILT },
      flag: { x: 1.45, z: -1.3, height: 3.4, whenDone: true },
      lock: { x: 0, y: 1.5, z: 0.9 },
    });
    plain(prop.root);
    prop.root.scale.setScalar(1.2);
    if (!build && a.iconUrl) {
      void relief(a.iconUrl, 1.6, 0.16).then((parts) => {
        const icon = new Parts();
        for (const g of parts) icon.add(g, C.page, 0, 0, 0);
        const mesh = icon.mesh('prop-icon', ctx.kit.plastic);
        mesh.position.set(Math.sin(COIN_YAW) * 0.32, 2.35, -0.65 + Math.cos(COIN_YAW) * 0.32);
        mesh.rotation.y = COIN_YAW;
        plain(mesh);
        prop.root.add(mesh);
      });
    }
    return prop;
  }
}

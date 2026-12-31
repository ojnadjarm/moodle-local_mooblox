import { Color, Vector3, type BufferGeometry } from 'three';
import { prism, cone } from '../world/landmarks/shapes';
import { join, limb, loft, painted, plate, skin, type Paint } from '../world/loft';
import { seededRandom } from '../world/random';
import { archSpots, archZ, DOOR, DOOR_YS, doorHalf, face, H, RED, type P3 } from './great-lighthouse';

/** ROUGH: the hall under the great lighthouse: her egg on a nest of her own scales, cracked by every finished course, and the one that hatches. Lit by its own fire: the light is painted in, so day, night and phone cost the same. */

/** Courses of the child: how many, how many finished. */
export interface Tally {
  readonly all: number;
  readonly done: number;
}
const share = (t: Tally): number => (t.all ? Math.min(1, t.done / t.all) : 0);
const hatched = (t: Tally): boolean => t.all > 0 && t.done >= t.all;

const NEST = { r: 2.5, y: 0.62 } as const;
const EGG = { r: 1.34, h: 3.7, rows: 9, cols: 10 } as const;
const SHELL = { a: 0x2f9f97, b: 0x25857f, c: 0x46b8a8, gold: 0xe3b04a, in: 0xf6e7c4 } as const;
const FIRE = new Color(0xffa23c);

/** A corner of the shell: row 0 at the foot to `rows` at the tip, every other row half a step round; `out` m proud. */
function shell(i: number, j: number, out = 0): Vector3 {
  const t = i / EGG.rows;
  const k = 0.5 - 0.5 * Math.cos(Math.PI * t);
  const r = EGG.r * 2 * Math.sqrt(Math.max(0, k * (1 - k))) * (1.13 - 0.36 * k) + out;
  const a = DOOR * (Math.PI / 180) + ((j + (i % 2) / 2) / EGG.cols) * Math.PI * 2;
  return new Vector3(Math.cos(a) * r, NEST.y + EGG.h * k + (i === EGG.rows ? out : 0), Math.sin(a) * r);
}

/** The cracks in the order they open, each a run of the shell's own edges: from the tip down the front first, then forks, then the sides. */
const CRACKS: readonly (readonly [Vector3, Vector3, number])[] = (() => {
  const out: [Vector3, Vector3, number][] = [];
  const run = (i0: number, j0: number, steps: string, wide: number): void => {
    let [i, j] = [i0, j0];
    [...steps].forEach((s, k) => {
      const from = shell(i, j, 0.012);
      // Down one row to the left or right corner below; along the row for a dash.
      if (s === '-') j += 1;
      else if (s === '_') j -= 1;
      else {
        j += s === 'l' ? (i % 2 ? 0 : -1) : i % 2 ? 1 : 0;
        i -= 1;
      }
      out.push([from, shell(i, j, 0.012), wide * (1 - (k / steps.length) * 0.65)]);
    });
  };
  run(8, 0, 'rlrlrl', 0.17);
  run(8, 9, 'lrllrl', 0.15);
  run(8, 1, 'rrlrlr', 0.15);
  run(5, 0, 'l_l', 0.11);
  run(6, 0, '-rr', 0.11);
  run(4, -1, 'll', 0.1);
  run(8, 9, '-', 0.13);
  run(3, 1, 'rl', 0.1);
  run(8, 7, 'lrlrl', 0.14);
  run(8, 3, 'rlrrl', 0.14);
  run(5, 2, '-r', 0.1);
  run(8, 5, 'lrlrlr', 0.14);
  run(5, 7, 'll-', 0.1);
  run(4, 4, 'r-l', 0.1);
  return out;
})();
const opened = (t: Tally): (typeof CRACKS)[number][] => CRACKS.slice(0, t.done ? Math.max(2, Math.round(share(t) * CRACKS.length)) : 0);

/** The whole egg: facets in three teals, a gold fleck here and there. */
function egg(): BufferGeometry[] {
  const random = seededRandom(77);
  const out: BufferGeometry[] = [];
  const mid = new Vector3(0, NEST.y + EGG.h * 0.45, 0);
  const tri = (a: Vector3, b: Vector3, c: Vector3): void => {
    const q = random();
    out.push(turned([a, b, c], mid, q < 0.07 ? SHELL.gold : q < 0.4 ? SHELL.b : q < 0.75 ? SHELL.a : SHELL.c));
  };
  for (let i = 0; i < EGG.rows; i++) for (let j = 0; j < EGG.cols; j++) {
    const o = i % 2;
    if (i > 0) tri(shell(i, j), shell(i, j + 1), shell(i + 1, j + o));
    if (i < EGG.rows - 1) tri(shell(i + 1, j), shell(i + 1, j + 1), shell(i, j + 1 - o));
  }
  return out;
}
/** One triangle turned away from `mid` (towards it with `inside`). */
function turned(q: readonly Vector3[], mid: Vector3, colour: number, inside = false): BufferGeometry {
  let [a, b, c] = q as [Vector3, Vector3, Vector3];
  const n = b.clone().sub(a).cross(c.clone().sub(a));
  if (n.dot(a.clone().sub(mid)) < 0 !== inside) [b, c] = [c, b];
  const k = new Color(colour);
  return painted([a, b, c].flatMap((v) => [v.x, v.y, v.z]), [a, b, c].flatMap(() => [k.r, k.g, k.b]));
}

/** The fire that shows through the open cracks: a wide ember line and a bright heart in it. */
function fire(t: Tally): BufferGeometry[] {
  const mid = new Vector3(0, NEST.y + EGG.h * 0.45, 0);
  const quad = (a: Vector3, b: Vector3, wa: number, wb: number, lift: number, colour: number): BufferGeometry[] => {
    const out = a.clone().add(b).multiplyScalar(0.5).sub(mid).normalize();
    const side = b.clone().sub(a).cross(out).normalize();
    const p = (v: Vector3, w: number): Vector3 => v.clone().addScaledVector(side, w).addScaledVector(out, lift);
    return [turned([p(a, wa), p(a, -wa), p(b, wb)], mid, colour), turned([p(a, -wa), p(b, -wb), p(b, wb)], mid, colour)];
  };
  return opened(t).flatMap(([a, b, w]) => [...quad(a, b, w * 0.62, w * 0.5, 0.012, 0xc8431c), ...quad(a, b, w * 0.34, w * 0.26, 0.03, 0xffb648)]);
}

/** Broken shell once it has hatched: the lower half with its jagged rim, the cap tipped over beside it. */
function broken(): BufferGeometry[] {
  const random = seededRandom(78);
  const out: BufferGeometry[] = [];
  const mid = new Vector3(0, NEST.y + 1.4, 0);
  const shade = (): number => { const q = random(); return q < 0.07 ? SHELL.gold : q < 0.4 ? SHELL.b : q < 0.75 ? SHELL.a : SHELL.c; };
  const both = (q: Vector3[], move: (v: Vector3) => Vector3, m: Vector3): void => void out.push(turned(q.map(move), m, shade()), turned(q.map((v) => move(v.clone().lerp(mid, 0.05))), m, SHELL.in, true));
  const still = (v: Vector3): Vector3 => v.clone();
  for (let i = 0; i < 4; i++) for (let j = 0; j < EGG.cols; j++) {
    const o = i % 2;
    if (i > 0 && (i < 3 || j % 3 !== 1)) both([shell(i, j), shell(i, j + 1), shell(i + 1, j + o)], still, mid);
    if (i < 3) both([shell(i + 1, j), shell(i + 1, j + 1), shell(i, j + 1 - o)], still, mid);
  }
  // The cap lies on its side by the nest.
  const top = new Vector3(0, NEST.y + EGG.h, 0);
  const tip = (v: Vector3): Vector3 => v.clone().sub(top).applyAxisAngle(new Vector3(0.35, 0, 1).normalize(), 2.15).add(new Vector3(2.15, 0.95, -2.1));
  for (let i = 6; i < EGG.rows; i++) for (let j = 0; j < EGG.cols; j++) {
    const o = i % 2;
    if (i > 6 || j % 2) both([shell(i, j), shell(i, j + 1), shell(i + 1, j + o)], tip, tip(mid));
    if (i < EGG.rows - 1) both([shell(i + 1, j), shell(i + 1, j + 1), shell(i, j + 1 - o)], tip, tip(mid));
  }
  return out;
}

/** The nest: a low stone step, her own shed scales standing round it like petals. */
function nest(): BufferGeometry[] {
  const out: BufferGeometry[] = [prism(NEST.r + 0.35, NEST.r + 0.5, 0.3, 14, 0xb9a9c0, 0, 0.1, 0), prism(1.9, 2.2, 0.42, 12, 0x6d4a3a, 0, 0.3, 0)];
  for (const [n, r, h, lean, turn, w] of [[11, 2.35, 1.0, 0.75, 0, 0.72], [9, 1.75, 1.05, 0.42, 0.3, 0.62]] as const) for (let k = 0; k < n; k++) {
    const a = ((k + turn) / n) * Math.PI * 2;
    const at = (o: number, y: number, s: number): P3 => { const q = r + o; return [Math.cos(a) * q - Math.sin(a) * s, 0.36 + y, Math.sin(a) * q + Math.cos(a) * s]; };
    const c = k % 2 ? RED.hi : RED.mid;
    out.push(plate([at(0, 0, -w * 0.6), at(0, 0, w * 0.6), at(lean * 0.6, h * 0.6, w), at(lean, h, 0), at(lean * 0.6, h * 0.6, -w)], 0.13, (p, m) => (m.y > 0.2 && p.y > 0.7 ? RED.gold : c)));
  }
  return out;
}

/** The hall's inside: floor, wall and a low dome. */
function room(): BufferGeometry[] {
  const out: BufferGeometry[] = [];
  const n = 14;
  const [r, mid] = [4.75, new Vector3(0, 3, 0)];
  const ys = [...DOOR_YS, H.eaves];
  const at = (deg: number, q: number, y: number): Vector3 => new Vector3(Math.cos((deg * Math.PI) / 180) * q, y, Math.sin((deg * Math.PI) / 180) * q);
  const ring = (y: number): Vector3[] => { const a = (Math.asin(Math.min(1, doorHalf(y) / r)) * 180) / Math.PI; return Array.from({ length: n + 1 }, (_, i) => at(DOOR + a + ((360 - 2 * a) * i) / n, r, y)); };
  for (let k = 0; k + 1 < ys.length; k++) {
    const [lo, hi] = [ring(ys[k]!), ring(ys[k + 1]!)];
    for (let i = 0; i < n; i++) out.push(face([lo[i]!, lo[i + 1]!, hi[i + 1]!, hi[i]!], mid, (i + k) % 2 ? 0xb5a5bd : 0xa496b2));
  }
  for (let i = 0; i < n; i++) {
    const [a, b] = [(i / n) * 360, ((i + 1) / n) * 360];
    out.push(face([at(a, 2.4, 0.1), at(b, 2.4, 0.1), at(b, 5.8, 0.1), at(a, 5.8, 0.1)], mid, i % 2 ? 0xd7cfd0 : 0xc6bcc6));
    out.push(face([at(a, r, H.eaves - 0.02), at(b, r, H.eaves - 0.02), at(b, 1.4, H.eaves + 1.7), at(a, 1.4, H.eaves + 1.7)], mid, i % 2 ? 0x2a7f7b : 0x236c6b), face([at(a, 1.4, H.eaves + 1.7), at(b, 1.4, H.eaves + 1.7), at(b, 0, H.eaves + 1.9), at(a, 0, H.eaves + 1.9)], mid, 0xd9a441));
  }
  return out;
}

/** The young one: her red is only on its wings, the rest is the teal of the shell; it sits up in the broken half and looks at who comes in (+z). */
function baby(): BufferGeometry[] {
  const [T, TL, G] = [0x3fb5a4, 0x2a8f86, 0xf6cf6a];
  const skinOf: Paint = (p, n) => (n.z > 0.5 && Math.abs(p.x) < 0.5 ? (Math.floor(p.y * 5) % 2 ? G : 0xe9b850) : n.y < -0.3 ? TL : (Math.floor(p.y * 3.1) + Math.floor(p.x * 3 + 20)) % 2 ? T : 0x37a798);
  const out: BufferGeometry[] = [
    limb([[0, 0.45, -0.4, 0.78], [0, 1.05, -0.3, 0.86], [0, 1.7, -0.08, 0.66], [0, 2.15, 0.08, 0.44], [0, 2.6, 0.2, 0.4]], skinOf, 9),
    loft([{ z: -0.72, y: 3.0, w: 0.5, h: 0.42 }, { z: -0.3, y: 3.08, w: 0.82, h: 0.68, c: 0.5 }, { z: 0.35, y: 3.02, w: 0.78, h: 0.6, c: 0.5 }, { z: 0.72, y: 2.86, w: 0.5, h: 0.36 }, { z: 1.15, y: 2.78, w: 0.42, h: 0.29 }, { z: 1.32, y: 2.77, w: 0.28, h: 0.18 }], (p, n) => (n.y < -0.35 ? G : n.y > 0.75 ? 0x55c9b4 : p.z > 0.6 ? 0x49bfad : T)),
    limb([[0.2, 0.4, -1.0, 0.5], [1.15, 0.55, -1.1, 0.36], [1.75, 0.8, -0.2, 0.25], [1.7, 0.95, 0.75, 0.15], [1.35, 1.2, 1.25, 0.04]], (_, n) => (n.y < -0.3 ? G : T), 6),
    plate([[1.4, 1.15, 1.15], [1.75, 1.55, 1.45], [1.15, 1.75, 1.7], [1.1, 1.2, 1.45]], 0.1, RED.web),
  ];
  for (const s of [-1, 1]) {
    // Big eyes under a soft brow, a glint in each.
    out.push(plate([[s * 0.42, 3.3, 0.66], [s * 0.74, 3.32, 0.42], [s * 0.86, 3.08, 0.3], [s * 0.78, 2.84, 0.42], [s * 0.46, 2.82, 0.66], [s * 0.34, 3.06, 0.76]], 0.16, 0xffc93c));
    out.push(plate([[s * 0.47, 3.24, 0.75], [s * 0.68, 3.24, 0.6], [s * 0.7, 2.93, 0.58], [s * 0.49, 2.92, 0.73]], 0.12, 0x1d1420), plate([[s * 0.5, 3.23, 0.82], [s * 0.58, 3.24, 0.77], [s * 0.58, 3.14, 0.77], [s * 0.5, 3.13, 0.82]], 0.06, 0xffffff));
    out.push(limb([[s * 0.34, 3.55, -0.3, 0.14], [s * 0.46, 3.85, -0.52, 0.1], [s * 0.42, 4.08, -0.78, 0.02]], RED.horn, 5));
    out.push(plate([[s * 0.7, 3.2, -0.25], [s * 1.5, 3.62, -0.7], [s * 1.3, 2.95, -0.75], [s * 0.7, 2.75, -0.35]], 0.1, RED.web), plate([[s * 0.14, 2.93, 1.27], [s * 0.24, 2.93, 1.22], [s * 0.2, 2.83, 1.29]], 0.08, RED.ink));
    // Paws on the shell's rim, haunches in it.
    out.push(limb([[s * 0.5, 1.75, 0.2, 0.3], [s * 0.78, 1.45, 0.7, 0.24], [s * 0.66, 1.42, 1.12, 0.2]], T, 6));
    for (const k of [-1, 0, 1]) out.push(cone(0.07, 0.24, 4, RED.horn).rotateX(2.2).translate(s * 0.66 + k * 0.13, 1.32, 1.3));
    out.push(limb([[s * 0.5, 0.9, -0.35, 0.55], [s * 0.85, 0.7, 0.1, 0.45], [s * 0.7, 0.5, 0.55, 0.25]], (_, n) => (n.y > 0.3 ? T : 0x37a798), 6));
    // Wings, half open: red like hers.
    const [root, wrist, a, b, c]: P3[] = [[s * 0.4, 2.0, -0.55], [s * 1.35, 3.0, -1.0], [s * 2.55, 3.45, -1.15], [s * 2.5, 2.35, -1.1], [s * 1.5, 1.6, -0.9]];
    out.push(limb([[...root!, 0.17], [...wrist!, 0.12], [...a!, 0.03]], RED.hi, 5), limb([[...wrist!, 0.1], [...b!, 0.03]], RED.mid, 4));
    out.push(plate([wrist!, a!, [s * 2.2, 2.85, -1.05]], 0.07, RED.web), plate([wrist!, [s * 2.2, 2.85, -1.05], b!], 0.07, RED.webLo), plate([wrist!, b!, [s * 1.85, 2.0, -0.98]], 0.07, RED.web), plate([wrist!, [s * 1.85, 2.0, -0.98], c!, root!], 0.07, RED.webLo));
  }
  for (const [y, z, h] of [[3.72, -0.35, 0.3], [3.45, -0.78, 0.3], [2.75, -0.42, 0.3], [2.2, -0.62, 0.34], [1.6, -1.0, 0.36]] as const) out.push(plate([[0, y + 0.16, z + 0.16], [0, y - 0.2, z - 0.05], [0, y + h * 0.5, z - h]], 0.12, RED.gold));
  return out;
}

/** The light in the hall, painted on: the sky from the door by day, and the egg's own fire. */
function lightUp(g: BufferGeometry, t: Tally, night: boolean): BufferGeometry {
  const [pos, n, col] = [g.getAttribute('position'), g.getAttribute('normal'), g.getAttribute('color')];
  const f = share(t);
  const heart = new Vector3(0, NEST.y + 1.7, 0);
  const power = 0.5 + f * 2.3;
  const cracks = opened(t).map(([a, b]) => a.clone().add(b).multiplyScalar(0.5));
  const [sky, day] = [new Color(night ? 0x232a56 : 0x8f93b8), night ? 0.05 : 0.62];
  const [p, m, d, a] = [new Vector3(), new Vector3(), new Vector3(), new Color()];
  for (let i = 0; i < pos.count; i += 3) {
    m.fromBufferAttribute(n, i);
    for (let k = 0; k < 3; k++) {
      p.fromBufferAttribute(pos, i + k);
      d.subVectors(heart, p);
      const far = d.length();
      const own = Math.hypot(p.x, p.z) < 1.5 && p.y > NEST.y && !hatched(t);
      const lit = own ? 0 : (power * Math.max(0.1, m.dot(d.normalize()))) / (1 + (far / 2.6) ** 2);
      // The shell itself: warm from within, hot along its cracks.
      let glow = own ? 0.02 + 0.1 * f : 0;
      if (own) for (const c of cracks) glow += 0.75 * Math.exp(-((c.distanceTo(p) / 0.2) ** 2));
      const door = day * Math.max(0, -m.z * 0.75 + m.y * 0.35 + 0.1) * Math.min(1, Math.max(0.25, (5.5 - p.z) / 8));
      a.fromBufferAttribute(col, i + k);
      col.setXYZ(i + k, a.r * (sky.r + door + lit * FIRE.r * 1.15) + Math.min(0.85, glow) * FIRE.r * 0.8, a.g * (sky.g + door + lit * FIRE.g * 1.15) + Math.min(0.85, glow) * FIRE.g * 0.7, a.b * (sky.b + door + lit * FIRE.b * 1.15) + Math.min(0.85, glow) * FIRE.b * 0.4);
    }
  }
  return g;
}

/** All that is in the hall for a child's `t`: `lit` carries its own light, `fire` shines. */
export function eggHall(t: Tally, night: boolean): { lit: BufferGeometry; fire: BufferGeometry | null } {
  const parts = [...room(), ...nest()];
  if (hatched(t)) parts.push(...broken(), ...baby().map((g) => g.rotateY(Math.PI).translate(0, NEST.y + 0.1, 0)));
  else parts.push(...egg());
  const f = hatched(t) ? [] : fire(t);
  return { lit: lightUp(join(parts), t, night), fire: f.length ? join(f) : null };
}

/** The gems in the door's arch, one per course: dark slate, or burning once it is finished. */
export function archGems(t: Tally): { dark: BufferGeometry | null; lit: BufferGeometry | null } {
  const size = Math.min(0.34, Math.max(0.17, 3.4 / t.all));
  const [dark, lit]: [BufferGeometry[], BufferGeometry[]] = [[], []];
  archSpots(t.all).forEach(({ x, y, turn }, k) => {
    const on = k < t.done;
    const ring = (r: number, z: number): Vector3[] => Array.from({ length: 6 }, (_, i) => new Vector3(Math.cos((i / 6) * Math.PI * 2) * r, Math.sin((i / 6) * Math.PI * 2) * r * 1.15, z));
    const g = skin([ring(size, 0), ring(size * 0.62, -size * 0.7)], (p, n) => (on ? (n.z < -0.9 ? 0xffd070 : p.y > 0 ? 0xff9a34 : 0xe8661c) : n.z < -0.9 ? 0x5d6478 : p.y > 0 ? 0x4a5064 : 0x353a4c), 'last').rotateZ(turn).translate(x, y, archZ(x, 0.42));
    (on ? lit : dark).push(g);
  });
  return { dark: dark.length ? join(dark) : null, lit: lit.length ? join(lit) : null };
}

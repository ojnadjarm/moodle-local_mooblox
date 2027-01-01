import { BufferAttribute, Color, Matrix4, Vector3, type BufferGeometry } from 'three';
import { LIT } from '../world/clockwork';
import { cone, prism } from '../world/landmarks/shapes';
import { block, join, painted, plate } from '../world/loft';
import { seededRandom } from '../world/random';
import { DOOR, DOOR_YS, doorHalf, face, H, HALL, hallShell } from './dragon-tower';
import { RED, type P3 } from './dragon-look';

/** The hall at the foot of the dragon's tower: her egg on a nest of her own scales, cracked by every course the child finished. Its light is painted in and shines as the lamps do. */

/** Courses of the child: how many, how many finished. */
export interface Tally {
  readonly all: number;
  readonly done: number;
}
const share = (t: Tally): number => (t.all ? Math.min(1, t.done / t.all) : 0);

export const NEST = { r: 2.0, y: 0.62 } as const;
export const EGG = { r: 1.34, h: 3.7, rows: 9, cols: 10 } as const;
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
  run(8, 7, 'lrlrl', 0.14);
  run(5, 0, 'l_l', 0.11);
  run(8, 3, 'rlrrl', 0.14);
  run(6, 0, '-rr', 0.11);
  run(8, 5, 'lrlrlr', 0.14);
  run(4, -1, 'll', 0.1);
  run(8, 9, '-', 0.13);
  run(3, 1, 'rl', 0.1);
  run(5, 2, '-r', 0.1);
  run(5, 7, 'll-', 0.1);
  run(4, 4, 'r-l', 0.1);
  return out;
})();
/** The facets that are out with everything finished: row, column, whether it points up. */
const GAPS = [[6, 0, true], [5, -1, false], [3, 0, true], [4, 1, false], [6, 4, true], [4, 6, true]] as const;
/** The cracks open for `t`: three with the first course finished, all only with the last. */
export const opened = (t: Tally): (typeof CRACKS)[number][] => CRACKS.slice(0, !t.done ? 0 : t.done >= t.all ? CRACKS.length : Math.min(CRACKS.length - 8, Math.max(3, Math.round(share(t) * CRACKS.length))));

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
/** One triangle turned away from `mid`. */
function turned(q: readonly Vector3[], mid: Vector3, colour: number): BufferGeometry {
  let [a, b, c] = q as [Vector3, Vector3, Vector3];
  const n = b.clone().sub(a).cross(c.clone().sub(a));
  if (n.dot(a.clone().sub(mid)) < 0) [b, c] = [c, b];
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
  const all = t.done > 0 && t.done >= t.all;
  const k = all ? 1.8 : 1;
  // With everything finished a few facets are gone and the fire looks out.
  const gaps = (all ? GAPS : []).map(([i, j, up]) => { const o = i % 2; const q = up ? [shell(i, j, 0.02), shell(i, j + 1, 0.02), shell(i + 1, j + o, 0.02)] : [shell(i + 1, j, 0.02), shell(i + 1, j + 1, 0.02), shell(i, j + 1 - o, 0.02)]; return turned(q, mid, 0xffa030); });
  return [...gaps, ...opened(t).flatMap(([a, b, w]) => [...quad(a, b, w * k * 0.62, w * k * 0.5, 0.012, 0xc8431c), ...quad(a, b, w * k * 0.34, w * k * 0.26, 0.03, 0xffb648)])];
}

/** The nest: a low stone step, her own shed scales standing round it like petals. */
function nest(): BufferGeometry[] {
  const out: BufferGeometry[] = [prism(NEST.r + 0.3, NEST.r + 0.42, 0.3, 14, 0xb9a9c0, 0, 0.1, 0), prism(1.6, 1.9, 0.42, 12, 0x6d4a3a, 0, 0.3, 0)];
  for (const [n, r, h, lean, turn, w] of [[11, 1.9, 0.95, 0.5, 0, 0.6], [9, 1.5, 1.05, 0.34, 0.3, 0.54]] as const) for (let k = 0; k < n; k++) {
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
  const [r, mid] = [HALL.inner, new Vector3(0, 3, 0)];
  const ys = [...DOOR_YS, H.eaves];
  const at = (deg: number, q: number, y: number): Vector3 => new Vector3(Math.cos((deg * Math.PI) / 180) * q, y, Math.sin((deg * Math.PI) / 180) * q);
  const ring = (y: number): Vector3[] => { const a = (Math.asin(Math.min(1, doorHalf(y) / r)) * 180) / Math.PI; return Array.from({ length: n + 1 }, (_, i) => at(DOOR + a + ((360 - 2 * a) * i) / n, r, y)); };
  for (let k = 0; k + 1 < ys.length; k++) {
    const [lo, hi] = [ring(ys[k]!), ring(ys[k + 1]!)];
    for (let i = 0; i < n; i++) out.push(face([lo[i]!, lo[i + 1]!, hi[i + 1]!, hi[i]!], mid, (i + k) % 2 ? 0xa99c9f : 0x978b92));
  }
  for (let i = 0; i < n; i++) {
    const [a, b] = [(i / n) * 360, ((i + 1) / n) * 360];
    out.push(face([at(a, 2.4, 0.1), at(b, 2.4, 0.1), at(b, 5.8, 0.1), at(a, 5.8, 0.1)], mid, i % 2 ? 0xd7cfd0 : 0xc6bcc6));
    out.push(face([at(a, r, H.eaves - 0.02), at(b, r, H.eaves - 0.02), at(b, 1.4, H.eaves + 1.7), at(a, 1.4, H.eaves + 1.7)], mid, i % 2 ? 0x2a7f7b : 0x236c6b), face([at(a, 1.4, H.eaves + 1.7), at(b, 1.4, H.eaves + 1.7), at(b, 0, H.eaves + 1.9), at(a, 0, H.eaves + 1.9)], mid, 0xd9a441));
  }
  return out;
}

/** Two lanterns on the back wall (bearing, height): the hall is never dark, whatever the egg does. */
const LANTERNS = [[228, 3.3], [312, 3.3]] as const;
const lanternAt = ([a, y]: readonly [number, number], r = HALL.inner - 0.34): Vector3 => new Vector3(Math.cos((a * Math.PI) / 180) * r, y, Math.sin((a * Math.PI) / 180) * r);
/** A lantern's piece on the wall, an edge to the room; what looks at the wall goes, so it is gone with the wall for an eye behind it. */
const hungUp = (l: (typeof LANTERNS)[number], g: BufferGeometry): BufferGeometry => {
  const q = g.rotateY(Math.PI / 4);
  const [n, keep] = [q.getAttribute('normal'), [] as number[]];
  for (let i = 0; i < n.count; i += 3) if (n.getX(i) < 0.1 && n.getY(i) < 0.9) keep.push(i, i + 1, i + 2);
  for (const name of ['position', 'normal', 'color']) { const a = q.getAttribute(name); q.setAttribute(name, new BufferAttribute(new Float32Array(keep.flatMap((i) => [a.getX(i), a.getY(i), a.getZ(i)])), 3)); }
  const p = lanternAt(l);
  return q.rotateY((-l[0] * Math.PI) / 180).translate(p.x, p.y, p.z);
};
const lanterns = (): BufferGeometry[] => LANTERNS.flatMap((l) => [block(0.44, 0.1, 0.44, 0x3a2f45, 0, -0.34, 0), cone(0.36, 0.3, 4, 0x3a2f45, 0, 0.3, 0).rotateY(Math.PI / 4)].map((g) => hungUp(l, g)));
const flames = (): BufferGeometry[] => LANTERNS.map((l) => hungUp(l, block(0.3, 0.58, 0.3, LIT, 0, 0, 0)));

/** The light in the hall, painted on: a little of the sky from the door, the lanterns, and the egg's own fire. */
function lightUp(g: BufferGeometry, t: Tally): BufferGeometry {
  const [pos, n, col] = [g.getAttribute('position'), g.getAttribute('normal'), g.getAttribute('color')];
  const f = share(t);
  const heart = new Vector3(0, NEST.y + 1.7, 0);
  const power = 0.4 + f * 2.4;
  const cracks = opened(t).map(([a, b]) => a.clone().add(b).multiplyScalar(0.5));
  const lamps = LANTERNS.map((l) => lanternAt(l));
  const [sky, warm] = [new Color(0x8f93b8), new Color(0xffc98a)];
  const [p, m, d, a] = [new Vector3(), new Vector3(), new Vector3(), new Color()];
  for (let i = 0; i < pos.count; i += 3) {
    m.fromBufferAttribute(n, i);
    for (let k = 0; k < 3; k++) {
      p.fromBufferAttribute(pos, i + k);
      const far = d.subVectors(heart, p).length();
      const own = Math.hypot(p.x, p.z) < 1.45 && p.y > NEST.y;
      const lit = own ? 0 : (power * Math.max(0.1, m.dot(d.normalize()))) / (1 + (far / 2.6) ** 2);
      let lamp = 0;
      for (const l of lamps) {
        const away = d.subVectors(l, p).length();
        lamp += (1.1 * Math.max(0.12, m.dot(d.normalize()))) / (1 + (away / 2.2) ** 2);
      }
      // The shell itself: warm from within, hot along its cracks.
      let glow = own ? 0.02 + 0.1 * f : 0;
      if (own) for (const c of cracks) glow += 0.75 * Math.exp(-((c.distanceTo(p) / 0.2) ** 2));
      glow = Math.min(0.85, glow);
      const door = 0.5 * Math.max(0, m.z * 0.75 + m.y * 0.35 + 0.1) * Math.min(1, Math.max(0.25, (5.5 + p.z) / 8));
      a.fromBufferAttribute(col, i + k);
      const by = (q: 'r' | 'g' | 'b', hot: number): number => a[q] * (sky[q] + door + lamp * warm[q] + lit * FIRE[q] * 1.15) + glow * FIRE[q] * hot;
      col.setXYZ(i + k, by('r', 0.8), by('g', 0.7), by('b', 0.4));
    }
  }
  return g;
}

/** All that is in the hall for a child's `t`, as it shines: the egg's stage is the only thing that changes. */
export function eggHall(t: Tally): BufferGeometry {
  const shine = (g: BufferGeometry[], k: number): BufferGeometry[] => g.map((q) => { q.getAttribute('color').applyMatrix4(new Matrix4().makeScale(k, k, k)); return q; });
  return join([lightUp(join([...room(), ...nest(), ...lanterns(), ...egg()]), t), ...shine(fire(t), 1.5), ...shine(flames(), 1.3)]);
}

/** The hall as it is bumped into: its walls inside and out and its floor; and the egg on its nest. */
export const hallWalls = (): BufferGeometry[] => [hallShell(), ...room()];
export const eggGuard = (): BufferGeometry => cone(NEST.r + 0.45, 7, 12, 0, 0, 0, 0);

import { BoxGeometry, BufferAttribute, CircleGeometry, Color, ConeGeometry, CylinderGeometry, TorusGeometry, Vector3, type BufferGeometry } from 'three';
import { block, painted, tag } from '../loft';
import { Surface } from '../surfaces';
import { poly, PropColour as C, tube } from './prop-shapes';
import type { Parts } from './parts';

/** How props are made: turned wood, planks, cut stone, sewn cloth, rope, nails and ink. Tone comes per face, so a detail costs few triangles. */

export type P3 = readonly [number, number, number];
type Tone = (p: Vector3, n: Vector3) => number;

/** A colour `k` times as light. */
export const tone = (hex: number, k: number): number => new Color(hex).multiplyScalar(k).getHex();

/** Paints each face on its own from its middle and its normal, flat-shaded. */
export function carve(g: BufferGeometry, paint: Tone): BufferGeometry {
  const flat = g.index ? g.toNonIndexed() : g;
  flat.deleteAttribute('uv');
  flat.computeVertexNormals();
  const pos = flat.getAttribute('position');
  const nrm = flat.getAttribute('normal');
  const col = new Float32Array(pos.count * 3);
  const [m, n, v, c] = [new Vector3(), new Vector3(), new Vector3(), new Color()];
  for (let t = 0; t < pos.count; t += 3) {
    m.set(0, 0, 0);
    for (let i = 0; i < 3; i++) m.add(v.fromBufferAttribute(pos, t + i));
    c.set(paint(m.divideScalar(3), n.fromBufferAttribute(nrm, t)));
    for (let i = 0; i < 3; i++) col.set([c.r, c.g, c.b], (t + i) * 3);
  }
  flat.setAttribute('color', new BufferAttribute(col, 3));
  return flat;
}

/** Two tones by turns round the y axis, `ends` on top and bottom. */
const round = (sides: number, a: number, b: number, ends: number): Tone => (_, n) => (Math.abs(n.y) > 0.9 ? ends : Math.floor((Math.atan2(n.z, n.x) / (Math.PI * 2)) * sides + sides * 2) % 2 ? a : b);

/** A wooden pole along y, facets in two tones, its sawn ends pale. */
export const pole = (r: number, h: number, sides = 6, foot = r): BufferGeometry => carve(new CylinderGeometry(r, foot, h, sides), round(sides, C.wood, C.woodShade, C.sawn));

/** A round bar along y in two tones of one colour. */
export const bar = (r: number, h: number, colour: number, sides = 8, foot = r, shade = 0.72): BufferGeometry => carve(new CylinderGeometry(r, foot, h, sides), round(sides, colour, tone(colour, shade), colour));

/** A plank: lit on top, its sawn ends pale. */
export function plank(w: number, h: number, d: number): BufferGeometry {
  const [ex, ey] = [w >= h && w >= d, h > w && h > d];
  return carve(new BoxGeometry(w, h, d), (_, n) => (Math.abs(ex ? n.x : ey ? n.y : n.z) > 0.9 ? C.sawn : n.y > 0.5 || (ey && n.z > 0.5) ? C.wood : C.woodShade));
}

/** A cut stone, one of three tones by `i`. */
export const stone = (w: number, h: number, d: number, i: number, taper = 1.12): BufferGeometry => tag(block(w, h, d, [C.rock, C.stone, C.creamShade][i % 3]!, 0, 0, 0, taper), Surface.rock);

/** A w x h board `d` thick with cut corners: the cheap rounded panel. */
export const board = (w: number, h: number, d: number, k = 0.1): BufferGeometry =>
  poly([[-w / 2 + k, -h / 2], [w / 2 - k, -h / 2], [w / 2, -h / 2 + k], [w / 2, h / 2 - k], [w / 2 - k, h / 2], [-w / 2 + k, h / 2], [-w / 2, h / 2 - k], [-w / 2, -h / 2 + k]], d);

/** A flat round mark that looks to +z. */
export const dot = (r: number, sides = 8): BufferGeometry => new CircleGeometry(r, sides);

/** Four-cornered faces, each seen from the side it turns counterclockwise on. */
export const faces = (list: readonly (readonly [P3, P3, P3, P3, number])[]): BufferGeometry => {
  const pos: number[] = [];
  const col: number[] = [];
  const c = new Color();
  for (const [a, b, d, e, hex] of list) {
    c.set(hex);
    for (const p of [a, b, d, a, d, e]) pos.push(...p), col.push(c.r, c.g, c.b);
  }
  return painted(pos, col);
};

/** Nail heads that stand out to +z. */
export function nails(p: Parts, at: readonly P3[], r = 0.06, colour: number = C.iron, yaw = 0, pitch = 0): void {
  for (const [x, y, z] of at) p.add(new ConeGeometry(r, r * 0.8, 5, 1, true), colour, x, y, z + r * 0.3, yaw, pitch + Math.PI / 2);
}

/** A row of `n` stitches from a to b on a face that looks to +z. */
export function stitch(p: Parts, a: P3, b: P3, n: number, colour: number = C.cream, w = 0.04): void {
  const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const len = Math.hypot(dx, dy) / n;
  for (let i = 0; i < n; i++) p.flat(len * 0.55, w, colour, a[0] + (dx * (i + 0.5)) / n, a[1] + (dy * (i + 0.5)) / n, a[2] + (dz * (i + 0.5)) / n, 0, 0, Math.atan2(dy, dx));
}

/** Rope through points. */
export const rope = (points: readonly P3[], r = 0.035, steps = points.length * 2): BufferGeometry => tube(points, r, steps, 4);

/** Rope wound `turns` times round a pole along y at (x, y, z). */
export function lash(p: Parts, x: number, y: number, z: number, r: number, turns = 3, pitch = 0, roll = 0): void {
  for (let i = 0; i < turns; i++) p.add(new TorusGeometry(r, 0.04, 3, 7).rotateX(Math.PI / 2), i % 2 ? C.creamShade : C.rope, x, y + (i - (turns - 1) / 2) * 0.075, z, 0, pitch, roll);
}

/** Cloth between two edges given as `at(along, up)`: `panels` strips of two near tones sewn together, pale seams, a hem along the foot. */
export function cloth(at: (v: number, u: number) => Vector3, panels: number, colour: number, out: Vector3, hem: number = C.cream, rows = 3): BufferGeometry {
  const list: [P3, P3, P3, P3, number][] = [];
  const [a, b, n] = [new Vector3(), new Vector3(), new Vector3()];
  const lift = out.clone().multiplyScalar(0.025);
  const quad = (v0: number, v1: number, u0: number, u1: number, hex: number, up: boolean): void => {
    const q = [at(v0, u0), at(v1, u0), at(v1, u1), at(v0, u1)];
    if (up) for (const p of q) p.add(lift);
    const [e, f, g, h] = q.map((p) => p.toArray() as unknown as P3) as [P3, P3, P3, P3];
    list.push(n.crossVectors(a.subVectors(q[1]!, q[0]!), b.subVectors(q[2]!, q[0]!)).dot(out) > 0 ? [e, f, g, h, hex] : [h, g, f, e, hex]);
  };
  for (let i = 0; i < panels; i++) {
    for (let j = 0; j < rows; j++) {
      quad(i / panels, (i + 1) / panels, j / rows, (j + 1) / rows, tone(colour, i % 2 ? 0.8 : 1.06), false);
      if (i) quad(i / panels - 0.012, i / panels + 0.012, j / rows, (j + 1) / rows, hem, true);
    }
    quad(i / panels, (i + 1) / panels, 0, 0.075, tone(hem, i % 2 ? 0.88 : 1), true);
  }
  return tag(faces(list), Surface.cloth);
}

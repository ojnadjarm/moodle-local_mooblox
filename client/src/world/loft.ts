import { BufferAttribute, BufferGeometry, Color, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Surface, type SurfaceId } from './surfaces';

/** One cut through a body: its centre, half width and half height; `c` is how much of each corner is cut away (0..1). */
export interface Cut {
  readonly z: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly x?: number;
  readonly c?: number;
}
/** A colour, or one per face from its centre and normal. */
export type Paint = number | ((p: Vector3, n: Vector3) => number);

/** Cut-corner body through `cuts` (z rising), flat-shaded: the avatars' block, tapered like the animal it is. */
export function loft(cuts: readonly Cut[], paint: Paint): BufferGeometry {
  const rings = cuts.map(({ x = 0, y, z, w, h, c = 0.45 }) =>
    [[w, -h * (1 - c)], [w, h * (1 - c)], [w * (1 - c), h], [-w * (1 - c), h], [-w, h * (1 - c)], [-w, -h * (1 - c)], [-w * (1 - c), -h], [w * (1 - c), -h]].map(([a, b]) => new Vector3(x + a!, y + b!, z)));
  return skin(rings, paint);
}

/** A limb along `path` ([x, y, z, radius, flatness]): `sides` round, flat-shaded. */
export function limb(path: readonly (readonly [number, number, number, number, number?])[], paint: Paint, sides = 6): BufferGeometry {
  const at = path.map(([x, y, z]) => new Vector3(x, y, z));
  const rings: Vector3[][] = [];
  path.forEach(([, , , r, flat = 1], i) => {
    const t = at[Math.min(at.length - 1, i + 1)]!.clone().sub(at[Math.max(0, i - 1)]!).normalize();
    const side = new Vector3(0, 1, 0).cross(t);
    if (side.lengthSq() < 1e-3) side.set(1, 0, 0);
    side.normalize();
    const up = t.clone().cross(side);
    const ring = Array.from({ length: sides }, (_, k) => {
      const a = ((k + 0.5) / sides) * Math.PI * 2;
      return at[i]!.clone().addScaledVector(side, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r * flat);
    });
    rings.push(i ? untwisted(rings[i - 1]!, ring) : ring);
  });
  return skin(rings, paint);
}

/** `ring` begun at the corner that lies best against `before`: the same corners, no twist in the skin between them. */
function untwisted(before: readonly Vector3[], ring: readonly Vector3[]): Vector3[] {
  const from = (s: number): Vector3[] => [...ring.slice(s), ...ring.slice(0, s)];
  const gap = (s: number): number => from(s).reduce((sum, p, k) => sum + p.distanceToSquared(before[k]!), 0);
  let best = 0;
  for (let s = 1; s < ring.length; s++) if (gap(s) < gap(best) - 1e-6) best = s;
  return from(best);
}

/** A flat pointed piece (ear, fin, wing): the outline in space, `d` thick along `n`. */
export function plate(points: readonly (readonly [number, number, number])[], d: number, paint: Paint): BufferGeometry {
  const v = points.map((p) => new Vector3(...p));
  const n = v[1]!.clone().sub(v[0]!).cross(v[2]!.clone().sub(v[0]!)).normalize().multiplyScalar(d / 2);
  return skin([v.map((p) => p.clone().sub(n)), v.map((p) => p.clone().add(n))], paint);
}

export function block(w: number, h: number, d: number, paint: Paint, x: number, y: number, z: number, taper = 1): BufferGeometry {
  const s = (k: number, yy: number) => [[k, 1], [-k, 1], [-k, -1], [k, -1]].map(([a, b]) => new Vector3(x + (a! * w) / 2, yy, z + (b! * k * d) / 2));
  return skin([s(taper, y - h / 2), s(1, y + h / 2)], paint);
}

/** Skin over rings of equal length, every face turned outwards and painted on its own; `ends`: which end rings are closed. */
export function skin(rings: readonly (readonly Vector3[])[], paint: Paint, ends: 'both' | 'last' | 'none' = 'both'): BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const all = new Vector3();
  let count = 0;
  const mids = rings.map((r) => {
    const m = new Vector3();
    for (const p of r) m.add(p), all.add(p), count++;
    return m.divideScalar(r.length);
  });
  all.divideScalar(count);
  const [n, e, c] = [new Vector3(), new Vector3(), new Vector3()];
  const k = new Color();
  const tri = (a: Vector3, b: Vector3, d: Vector3, from: Vector3): void => {
    n.subVectors(b, a).cross(e.subVectors(d, a));
    if (n.lengthSq() < 1e-12) return;
    n.normalize();
    c.copy(a).add(b).add(d).divideScalar(3);
    if (n.dot(e.subVectors(c, from)) < 0) [b, d] = [d, b], n.negate();
    for (const p of [a, b, d]) pos.push(p.x, p.y, p.z);
    k.set(typeof paint === 'number' ? paint : paint(c, n));
    for (let i = 0; i < 3; i++) col.push(k.r, k.g, k.b);
  };
  const m = rings[0]!.length;
  for (let i = 0; i + 1 < rings.length; i++) {
    const mid = mids[i]!.clone().add(mids[i + 1]!).multiplyScalar(0.5);
    for (let j = 0; j < m; j++) {
      const [a, b, d, f] = [rings[i]![j]!, rings[i]![(j + 1) % m]!, rings[i + 1]![(j + 1) % m]!, rings[i + 1]![j]!];
      tri(a, b, d, mid), tri(a, d, f, mid);
    }
  }
  for (const i of { both: [0, rings.length - 1], last: [rings.length - 1], none: [] }[ends]) for (let j = 1; j + 1 < m; j++) tri(rings[i]![0]!, rings[i]![j]!, rings[i]![j + 1]!, rings.length > 1 ? mids[i ? i - 1 : 1]! : all);
  return painted(pos, col);
}

export function painted(pos: readonly number[], col: readonly number[]): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
  g.computeVertexNormals();
  return tag(g, Surface.metal);
}

/** Tags every vertex with one painted surface (`Surface.metal` = plain colour). */
export function tag(g: BufferGeometry, s: SurfaceId): BufferGeometry {
  g.setAttribute('surface', new BufferAttribute(new Float32Array(g.getAttribute('position').count).fill(s), 1));
  return g;
}

export function join(parts: readonly BufferGeometry[]): BufferGeometry {
  return mergeGeometries(parts.map((p) => {
    const g = p.index ? p.toNonIndexed() : p;
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'color', 'surface'].includes(name)) g.deleteAttribute(name);
    return g.getAttribute('surface') ? g : tag(g, Surface.metal);
  }))!;
}

import { AdditiveBlending, BufferGeometry, Color, CylinderGeometry, DoubleSide, Float32BufferAttribute, IcosahedronGeometry, MeshBasicMaterial, Vector3, type Mesh } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { UNLIT } from '../world/climate-look';
import { CAMPUS } from '../world/look';
import { seededRandom } from '../world/random';

/** Unlit, see-through, unfogged material for far weather (it stands past the haze and must still read); what has no light of its own darkens with the night. */
export const unlit = (opts: { colour?: number; vertex?: boolean; add?: boolean } = {}): MeshBasicMaterial => {
  const m = new MeshBasicMaterial({
    color: opts.colour ?? 0xffffff,
    vertexColors: opts.vertex ?? false,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
    side: DoubleSide,
    ...(opts.add ? { blending: AdditiveBlending } : {}),
  });
  if (!opts.add && (opts.colour ?? 0xffffff) === 0xffffff) m.color = UNLIT;
  return m;
};

export const opacity = (m: Mesh, a: number): void => {
  (m.material as MeshBasicMaterial).opacity = a;
};

/** One puff: centre, radius, and an optional squash per axis. */
export type Puff = readonly [x: number, y: number, z: number, r: number, sx?: number, sy?: number, sz?: number];

const SUN = new Vector3(...CAMPUS.sun.dir).normalize();

/**
 * A faceted low-poly cloud from puffs, lit once on the CPU: a flat base at `base` (real cumulus sit on a level floor), colour
 * from `low` (base) to `high` (top), each face brightened toward the sun and shaded away from it, so it reads round.
 */
export function litCloud(puffs: readonly Puff[], o: { base: number; top: number; low: number; high: number; detail?: number }): BufferGeometry {
  const g = mergeGeometries(puffs.map(([x, y, z, r, sx = 1, sy = 1, sz = 1]) => new IcosahedronGeometry(r, o.detail ?? 1).scale(sx, sy, sz).translate(x, y, z)))!;
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) if (pos.getY(i) < o.base) pos.setY(i, o.base);
  g.computeVertexNormals();
  const nrm = g.getAttribute('normal');
  const low = new Color(o.low);
  const high = new Color(o.high);
  const c = new Color();
  const cols: number[] = [];
  for (let i = 0; i < pos.count; i++) {
    const u = Math.min(1, Math.max(0, (pos.getY(i) - o.base) / (o.top - o.base)));
    const lit = nrm.getX(i) * SUN.x + nrm.getY(i) * SUN.y + nrm.getZ(i) * SUN.z;
    c.copy(low).lerp(high, u * u * (3 - 2 * u)).multiplyScalar(0.72 + 0.38 * Math.max(0, lit) - 0.12 * Math.max(0, -lit));
    cols.push(c.r, c.g, c.b);
  }
  return g.setAttribute('color', new Float32BufferAttribute(cols, 3));
}

/** A ring of `n` puffs round (0, y, 0), radius `spread`, each `r` (± jitter), seeded. */
export function puffRing(n: number, y: number, spread: number, r: number, seed: number, squash = 0.62): Puff[] {
  const rand = seededRandom(seed);
  return Array.from({ length: n }, (_, k) => {
    const a = (k / n) * Math.PI * 2 + rand() * 0.6;
    const d = spread * (0.35 + rand() * 0.65);
    return [Math.cos(a) * d, y + (rand() - 0.3) * r * 0.5, Math.sin(a) * d, r * (0.7 + rand() * 0.5), 1, squash, 1] as const;
  });
}

/** Slanted quads hanging from `top` to the sea round a circle of `spread` m, grey-blue fading out downwards (vertex alpha). */
export function curtains(n: number, spread: number, top: number, seed: number, colour: readonly [number, number, number] = [0.62, 0.68, 0.78]): BufferGeometry {
  const rand = seededRandom(seed);
  const pos: number[] = [];
  const col: number[] = [];
  for (let k = 0; k < n; k++) {
    const a = rand() * Math.PI * 2;
    const r = spread * (0.15 + rand() * 0.85);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const w = 1.5 + rand() * 2.5;
    const h = top * (0.9 + rand() * 0.15);
    const lean = 2 + rand() * 3;
    const yaw = rand() * Math.PI;
    const ux = Math.cos(yaw);
    const uz = Math.sin(yaw);
    const quad = [[x - w * ux, h, z - w * uz], [x + w * ux, h, z + w * uz], [x + w * ux + lean, 0, z + w * uz], [x - w * ux, h, z - w * uz], [x + w * ux + lean, 0, z + w * uz], [x - w * ux + lean, 0, z - w * uz]];
    for (const p of quad) {
      pos.push(...p);
      col.push(...colour, p[1]! > 0 ? 0.9 : 0.1);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new Float32BufferAttribute(col, 4));
  return g;
}

/** A zigzag lightning bolt `height` m tall from y `height` down to the sea, thinning as it goes, with one fork (a flat ribbon). */
export function boltGeometry(rand: () => number, height: number, width = 0.9): BufferGeometry {
  const pos: number[] = [];
  const ribbon = (pts: [number, number][], w0: number): void => {
    for (let i = 0; i + 1 < pts.length; i++) {
      const [ax, ay] = pts[i]!;
      const [bx, by] = pts[i + 1]!;
      const w = w0 * (1 - (0.7 * i) / pts.length);
      pos.push(ax - w, ay, 0, ax + w, ay, 0, bx + w, by, 0, ax - w, ay, 0, bx + w, by, 0, bx - w, by, 0);
    }
  };
  const main: [number, number][] = [[0, height]];
  const step = height / 9;
  for (let y = height - step; y > 0; y -= step) main.push([main[main.length - 1]![0] + (rand() - 0.5) * step * 0.9, Math.max(0, y)]);
  main.push([main[main.length - 1]![0] + (rand() - 0.5) * step * 0.4, 0]);
  ribbon(main, width);
  const from = main[3]!;
  const fork: [number, number][] = [from];
  for (let k = 1; k < 4; k++) fork.push([from[0] + k * step * 0.6 * (rand() < 0.5 ? -1 : 1), from[1] - k * step * 0.8]);
  ribbon(fork, width * 0.5);
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  return g;
}

/** An open cone of light `length` m long hanging down from y 0, warm at the top and fading out before the sea (vertex alpha). */
export function shaftGeometry(top: number, bottom: number, length: number): BufferGeometry {
  const g = new CylinderGeometry(top, bottom, length, 6, 4, true).translate(0, -length / 2, 0);
  const p = g.getAttribute('position');
  const cols: number[] = [];
  for (let i = 0; i < p.count; i++) cols.push(1, 0.95, 0.78, Math.max(0, 1 + p.getY(i) / (length * 0.85)));
  return g.setAttribute('color', new Float32BufferAttribute(cols, 4));
}

/** Frees every mesh under `root` (geometry and material). */
export function freeAll(root: { traverse(f: (o: unknown) => void): void }): void {
  root.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    m.geometry.dispose();
    (m.material as MeshBasicMaterial).dispose();
  });
}

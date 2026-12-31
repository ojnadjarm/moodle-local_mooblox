import { BufferAttribute, Color, IcosahedronGeometry, Vector3, type BufferGeometry } from 'three';
import { bakeAo } from './landmarks/shapes';
import { join, limb, painted, skin, tag, type Paint } from './loft';
import { seededRandom } from './random';
import { Surface } from './surfaces';

const LEAF = { sun: 0xacd968, lit: 0x86ca5c, side: 0x62b757, under: 0x46a05c } as const;
const BARK = { ridge: 0xa8734a, groove: 0x74492f, moss: 0x7fa652 } as const;

interface Skins {
  readonly wood: BufferGeometry[];
  readonly crown: BufferGeometry[];
  readonly leaves: { pos: number[]; col: number[] };
}

/** Lit from above and from the sun's side. */
const SUN = new Vector3(0.35, 0.85, 0.4).normalize();
const shade = (n: Vector3): number => {
  const k = n.dot(SUN);
  return k > 0.72 ? LEAF.sun : k > 0.2 ? LEAF.lit : k > -0.35 ? LEAF.side : LEAF.under;
};

/** One cushion of the crown: a cut lump, shingled with `leaves` folded leaves that hang outwards and break its outline. */
function cushion(out: Skins, c: Vector3, r: number, leaves: number, random: () => number): void {
  const g = new IcosahedronGeometry(1, 1);
  g.deleteAttribute('uv');
  const pos = g.getAttribute('position');
  const [phase, v, n] = [random() * 9, new Vector3(), new Vector3()];
  const swell = (d: Vector3): number => 1 + 0.13 * Math.sin(d.x * 4.1 + phase) * Math.cos(d.z * 3.7 - phase) + 0.07 * Math.sin(d.y * 6 + phase);
  const on = (d: Vector3, k = 1): Vector3 => d.clone().multiplyScalar(r * k * swell(d)).multiply(SQUASH).add(c);
  const at: number[] = [];
  const col: number[] = [];
  const k = new Color();
  for (let t = 0; t < pos.count; t += 3) {
    const tri = [0, 1, 2].map((i) => on(v.fromBufferAttribute(pos, t + i)));
    n.subVectors(tri[1]!, tri[0]!).cross(v.subVectors(tri[2]!, tri[0]!)).normalize();
    k.set(shade(n)).multiplyScalar(0.94 + random() * 0.12);
    for (const p of tri) at.push(p.x, p.y, p.z), col.push(k.r, k.g, k.b);
  }
  out.crown.push(tag(painted(at, col), Surface.foliage));
  for (let i = 0; i < leaves; i++) {
    // Even over the cushion (golden spiral), thinner underneath.
    const y = 1 - (i + 0.5) * (1.45 / leaves);
    const a = i * 2.39996 + phase;
    const s = Math.sqrt(1 - y * y);
    const d = new Vector3(Math.cos(a) * s, y, Math.sin(a) * s);
    const [len, wide] = [r * (0.28 + random() * 0.12), r * (0.12 + random() * 0.03)];
    const side = new Vector3(-Math.sin(a), (random() - 0.5) * 0.7, Math.cos(a)).normalize();
    const down = d.clone().cross(side).normalize();
    if (down.y > 0) down.negate();
    const root = on(d, 0.97);
    const tip = root.clone().addScaledVector(down, len).addScaledVector(d, len * 0.3);
    const mid = root.clone().addScaledVector(down, len * 0.4).addScaledVector(d, len * 0.3);
    k.set(shade(d)).lerp(new Color(LEAF.sun), 0.1 + random() * 0.22);
    for (const w of [-1, 1]) {
      const edge = mid.clone().addScaledVector(side, wide * w).addScaledVector(d, -wide * 0.55);
      const [p, q] = n.subVectors(edge, root).cross(v.subVectors(tip, root)).dot(d) > 0 ? [edge, tip] : [tip, edge];
      for (const u of [root, p, q]) out.leaves.pos.push(u.x, u.y, u.z), out.leaves.col.push(k.r, k.g, k.b);
      k.multiplyScalar(0.84);
    }
  }
}
const SQUASH = new Vector3(1, 0.8, 1);

/** A trunk of bark ridges that spreads into roots, moss on its north foot, and the branches that carry the cushions `to`. */
function trunk(out: Skins, h: number, lean: readonly [number, number], to: readonly Vector3[], random: () => number): void {
  const r = h * 0.05;
  const sides = 10;
  const turn = random() * 6;
  const ring = (y: number, k: number, groove: number): Vector3[] => Array.from({ length: sides }, (_, i) => {
    const a = turn + (i / sides) * Math.PI * 2 + y * 0.12;
    const q = r * k * (i % 2 ? 1 : groove);
    const t = Math.max(0, y / (h * 0.5));
    return new Vector3(Math.cos(a) * q + lean[0] * t * t, y, Math.sin(a) * q + lean[1] * t * t);
  });
  const bark: Paint = (p, n) => (p.y < h * 0.14 && n.x < -0.25 ? BARK.moss : (Math.floor(((Math.atan2(n.z, n.x) - turn) / (Math.PI * 2)) * sides * 2 + 200) + Math.floor(p.y * 2.2)) % 3 ? BARK.ridge : BARK.groove);
  out.wood.push(tag(skin([ring(-0.12, 2.6, 0.45), ring(h * 0.035, 1.75, 0.6), ring(h * 0.12, 1.2, 0.76), ring(h * 0.3, 1, 0.8), ring(h * 0.5, 0.92, 0.84)], bark), Surface.bark));
  const fork = new Vector3(lean[0], h * 0.47, lean[1]);
  for (const c of to) out.wood.push(tag(limb([[fork.x, fork.y, fork.z, r * 0.62], [(fork.x + c.x) / 2, (fork.y * 0.62 + c.y * 0.38), (fork.z + c.z) / 2, r * 0.46], [c.x, c.y, c.z, r * 0.28]], BARK.groove, 3), Surface.bark));
}

/** Cushions of a crown, as [bearing, out, up, size] in tree heights: the big tree, its neighbour, the young one. */
const CROWNS = [
  [[0, 0.02, 0.84, 0.2], [0.5, 0.24, 0.66, 0.2], [2.0, 0.26, 0.6, 0.17], [3.3, 0.25, 0.7, 0.19], [4.7, 0.27, 0.58, 0.18], [5.7, 0.12, 0.62, 0.16]],
  [[0, 0.04, 0.8, 0.23], [1.1, 0.22, 0.6, 0.2], [3.2, 0.24, 0.64, 0.2], [5.1, 0.22, 0.56, 0.18]],
  [[0.4, 0.05, 0.78, 0.27], [2.4, 0.18, 0.56, 0.22], [5.0, 0.18, 0.6, 0.2]],
] as const;

function tree(out: Skins, x: number, z: number, h: number, kind: 0 | 1 | 2, random: () => number): void {
  const turn = random() * 6;
  const lean = [(random() - 0.5) * h * 0.09, (random() - 0.5) * h * 0.09] as const;
  const mine: Skins = { wood: [], crown: [], leaves: { pos: [], col: [] } };
  const spots = CROWNS[kind].map(([a, o, y, r]) => ({ c: new Vector3(Math.cos(a + turn) * o * h + lean[0], y * h, Math.sin(a + turn) * o * h + lean[1]), r: r * h }));
  trunk(mine, h, lean, spots.slice(1).map((s) => s.c), random);
  for (const { c, r } of spots) cushion(mine, c, r, kind === 0 ? 30 : 24, random);
  for (const g of mine.wood) out.wood.push(g.translate(x, 0, z));
  for (const g of mine.crown) out.crown.push(g.translate(x, 0, z));
  mine.leaves.pos.forEach((q, i) => out.leaves.pos.push(i % 3 === 0 ? q + x : i % 3 === 2 ? q + z : q));
  out.leaves.col.push(...mine.leaves.col);
}

/** A fern: arching fronds, two halves each. */
export function fern(x: number, z: number, r: number, random: () => number, y = 0): BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const k = new Color();
  const n = 8;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + random() * 0.4;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const reach = r * (0.8 + random() * 0.4);
    const at = (o: number, up: number, w: number): [number, number, number] => [x + c * o * reach - s * w, y + up * r, z + s * o * reach + c * w];
    const [root, knee, tip] = [at(0.05, 0.02, 0), at(0.55, 0.72, 0), at(1.15, 0.38, 0)];
    for (const w of [-1, 1]) {
      const [e1, e2] = [at(0.5, 0.58, w * r * 0.17), at(0.85, 0.5, w * r * 0.12)];
      k.set(w > 0 ? 0x63b45c : 0x3f9660).multiplyScalar(0.92 + random() * 0.16);
      for (const t of [[root, knee, e1], [e1, knee, e2], [e2, knee, tip]] as const) for (const q of w > 0 ? [t[0], t[2], t[1]] : t) pos.push(...q), col.push(k.r, k.g, k.b);
    }
  }
  return painted(pos, col);
}

/** Three trees of one kind as one group: old, middle, young, with a bush and ferns at their feet. */
export function grove(seed: number): { readonly wood: BufferGeometry; readonly leaves: BufferGeometry; readonly trunks: readonly (readonly [number, number])[] } {
  const random = seededRandom(seed);
  const base = random() * Math.PI * 2;
  const spots = ([[0, 0, 6.4], [2.5, 0, 4.7], [2.3, 2, 3.3]] as const).map(([d, da, h]) => [Math.cos(base + da) * d, Math.sin(base + da) * d, h] as const);
  const out: Skins = { wood: [], crown: [], leaves: { pos: [], col: [] } };
  spots.forEach(([x, z, h], i) => tree(out, x, z, h, i as 0 | 1 | 2, random));
  const bush = [Math.cos(base + 3.6) * 1.9, Math.sin(base + 3.6) * 1.9] as const;
  cushion(out, new Vector3(bush[0], 0.42, bush[1]), 0.8, 16, random);
  cushion(out, new Vector3(bush[0] * 0.8 + 0.7, 0.3, bush[1] * 0.8 - 0.5), 0.55, 9, random);
  const ferns = [1.1, 3.0, 5.2].map((a) => fern(Math.cos(base + a) * 1.15, Math.sin(base + a) * 1.15, 0.62, random));
  const wood = bakeAo(join([...out.wood, ...out.crown]), 0, 1.6, 0.34);
  return { wood: swaying(wood), leaves: swaying(join([painted(out.leaves.pos, out.leaves.col), ...ferns])), trunks: spots.map(([x, z]) => [x, z] as const) };
}

/** Crowns move in the wind, more the higher they are. */
function swaying(g: BufferGeometry): BufferGeometry {
  const pos = g.getAttribute('position');
  const w = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) w[i] = Math.min(1.2, Math.max(0, pos.getY(i) - 0.3) ** 2 * 0.035);
  g.setAttribute('sway', new BufferAttribute(w, 1));
  return g;
}

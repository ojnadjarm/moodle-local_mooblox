import { BufferAttribute, Color, IcosahedronGeometry, OctahedronGeometry, Vector3, type BufferGeometry } from 'three';
import { bakeAo, facet } from './landmarks/shapes';
import type { ThemeId } from './landmarks/themes';
import { join, limb, painted, skin, tag, type Paint } from './loft';
import { seededRandom } from './random';
import { EVERGREEN, Surface, TURNS } from './surfaces';

export type Species = 'oak' | 'fir' | 'birch' | 'dragontree' | 'palm';
/** An island grows one species: fox oaks, bear firs, owl birches, dragon trees for the dragon, palms for the whale. */
export const SPECIES: Readonly<Record<ThemeId, Species>> = { arts: 'oak', sports: 'fir', library: 'birch', science: 'dragontree', harbour: 'palm' };

/** A crown's greens: turned to the sun, lit, to the side, underneath. */
type Greens = readonly [number, number, number, number];
const GREENS: Readonly<Record<Species, Greens>> = {
  oak: [0xacd968, 0x86ca5c, 0x62b757, 0x46a05c],
  fir: [0x86c46a, 0x5dab62, 0x44945c, 0x33784f],
  birch: [0xd3e07a, 0xb2d264, 0x8cc05c, 0x6aa85a],
  dragontree: [0x9fd08a, 0x74bb7c, 0x529f74, 0x3f8568],
  palm: [0xb9db6a, 0x8fcb5c, 0x66b25a, 0x4a9658],
};
const MOSS = 0x7fa652;

/** Whether a species turns with the seasons and lets its leaves go; firs and palms stay green. */
export const sheds = (s: Species): boolean => s !== 'fir' && s !== 'palm';

type Rand = () => number;

/** A tree being built: solid parts that cast the shadow, and loose leaves drawn only up close. */
class Skins {
  readonly solid: BufferGeometry[] = [];
  /** The same tree in few triangles, for far off and for its shadow; empty where a species has none. */
  readonly far: BufferGeometry[] = [];
  readonly pos: number[] = [];
  readonly col: number[] = [];
  private readonly k = new Color();
  private readonly n = new Vector3();
  private readonly v = new Vector3();

  /** What its crown and its loose leaves are made of: most trees turn with the seasons. */
  readonly crown: number;
  readonly foliage: number;

  constructor(private readonly greens: Greens, evergreen = false) {
    this.crown = Surface.foliage + (evergreen ? EVERGREEN : 0);
    this.foliage = Surface.metal + (evergreen ? 0 : TURNS);
  }

  /** Lit from above and from the sun's side. */
  shade(n: Vector3): number {
    const k = n.dot(SUN);
    return this.greens[k > 0.72 ? 0 : k > 0.2 ? 1 : k > -0.35 ? 2 : 3];
  }

  /** A loose triangle that faces `out`; `both`: seen from behind too. */
  leaf(a: Vector3, b: Vector3, c: Vector3, out: Vector3, colour: number, gain: number, both = false): void {
    this.k.set(colour).multiplyScalar(gain);
    const flip = this.n.subVectors(b, a).cross(this.v.subVectors(c, a)).dot(out) < 0;
    for (const q of flip ? [a, c, b] : [a, b, c]) this.pos.push(q.x, q.y, q.z), this.col.push(this.k.r, this.k.g, this.k.b);
    if (both) for (const q of flip ? [a, b, c] : [a, c, b]) this.pos.push(q.x, q.y, q.z), this.col.push(this.k.r * 0.8, this.k.g * 0.8, this.k.b * 0.8);
  }
}
const SUN = new Vector3(0.35, 0.85, 0.4).normalize();

export interface Lump {
  readonly c: Vector3;
  readonly r: number;
}

/** One cushion of a crown: a cut lump, shingled with folded leaves that hang outwards and break its outline; what lies inside a neighbour is left out. */
function cushion(out: Skins, { c, r }: Lump, leaves: number, random: Rand, squash: Vector3, all: readonly Lump[] = []): void {
  const pos = new IcosahedronGeometry(1, 1).getAttribute('position');
  const [phase, v, n] = [random() * 9, new Vector3(), new Vector3()];
  const swell = (d: Vector3): number => 1 + 0.13 * Math.sin(d.x * 4.1 + phase) * Math.cos(d.z * 3.7 - phase) + 0.07 * Math.sin(d.y * 6 + phase);
  const on = (d: Vector3, k = 1): Vector3 => d.clone().multiplyScalar(r * k * swell(d)).multiply(squash).add(c);
  const buried = (p: Vector3): boolean => all.some((o) => o.c !== c && v.subVectors(p, o.c).divide(squash).length() < o.r * 0.8);
  const at: number[] = [];
  const col: number[] = [];
  const k = new Color();
  for (let t = 0; t < pos.count; t += 3) {
    const tri = [0, 1, 2].map((i) => on(v.fromBufferAttribute(pos, t + i)));
    if (tri.every(buried)) continue;
    n.subVectors(tri[1]!, tri[0]!).cross(v.subVectors(tri[2]!, tri[0]!)).normalize();
    k.set(out.shade(n)).multiplyScalar(0.94 + random() * 0.12);
    for (const p of tri) at.push(p.x, p.y, p.z), col.push(k.r, k.g, k.b);
  }
  out.solid.push(tag(painted(at, col), out.crown));
  for (let i = 0; i < leaves; i++) {
    // Even over the cushion (golden spiral), none underneath.
    const y = 1 - (i + 0.5) * (1.35 / leaves);
    const a = i * 2.39996 + phase;
    const s = Math.sqrt(1 - y * y);
    const d = new Vector3(Math.cos(a) * s, y, Math.sin(a) * s);
    const [len, wide] = [r * (0.3 + random() * 0.13), r * (0.13 + random() * 0.03)];
    const side = new Vector3(-Math.sin(a), (random() - 0.5) * 0.7, Math.cos(a)).normalize();
    const down = d.clone().cross(side).normalize();
    if (down.y > 0) down.negate();
    const root = on(d, 0.97);
    if (buried(root)) continue;
    const tip = root.clone().addScaledVector(down, len).addScaledVector(d, len * 0.3);
    const mid = root.clone().addScaledVector(down, len * 0.4).addScaledVector(d, len * 0.3);
    for (const w of [-1, 1]) out.leaf(root, mid.clone().addScaledVector(side, wide * w).addScaledVector(d, -wide * 0.55), tip, d, out.shade(d), w > 0 ? 0.95 : 1.14);
  }
}

/** A cushion as a cut lump of 20 faces, as big as the shingled one. */
function plainCushion(out: Skins, { c, r }: Lump, squash: Vector3): BufferGeometry {
  const pos = new IcosahedronGeometry(r * 1.1, 0).getAttribute('position');
  const [at, col, k]: [number[], number[], Color] = [[], [], new Color()];
  const n = new Vector3();
  for (let t = 0; t < pos.count; t += 3) {
    const tri = [0, 1, 2].map((i) => new Vector3().fromBufferAttribute(pos, t + i).multiply(squash).add(c));
    k.set(out.shade(n.copy(tri[0]!).add(tri[1]!).add(tri[2]!).divideScalar(3).sub(c).normalize()));
    for (const p of tri) at.push(p.x, p.y, p.z), col.push(k.r, k.g, k.b);
  }
  return tag(painted(at, col), out.crown);
}

interface Bark {
  readonly ridge: number;
  readonly groove: number;
  readonly sides: number;
  /** Trunk radius over the tree's height. */
  readonly thick: number;
}

/** A trunk of bark ridges that spreads into roots, with moss on its north foot, up to `top`; returns its head. */
function trunk(out: Skins, h: number, top: number, lean: Vector3, bark: Bark, random: Rand): Vector3 {
  const r = h * bark.thick;
  const sides = h < 5 ? bark.sides - 2 : bark.sides;
  const turn = random() * 6;
  const ring = (y: number, k: number, groove: number): Vector3[] => Array.from({ length: sides }, (_, i) => {
    const a = turn + (i / sides) * Math.PI * 2 + y * 0.12;
    const q = r * k * (i % 2 ? 1 : groove);
    const t = Math.max(0, y / top);
    return new Vector3(Math.cos(a) * q + lean.x * t * t, y, Math.sin(a) * q + lean.z * t * t);
  });
  const colour: Paint = (p, n) => (p.y < h * 0.14 && n.x < -0.25 ? MOSS : (Math.floor(((Math.atan2(n.z, n.x) - turn) / (Math.PI * 2)) * sides * 2 + 200) + Math.floor(p.y * 2.2)) % 3 ? bark.ridge : bark.groove);
  out.solid.push(tag(skin([ring(-0.1, 2.5, 0.5), ring(h * 0.035, 1.7, 0.6), ring(h * 0.12, 1.15, 0.78), ring(top * 0.62, 0.95, 0.82), ring(top, 0.85, 0.86)], colour), Surface.bark));
  return new Vector3(lean.x, top * 0.95, lean.z);
}

const branch = (out: Skins, from: Vector3, to: Vector3, r: number, colour: number): void =>
  void out.solid.push(tag(limb([[from.x, from.y, from.z, r], [(from.x + to.x) / 2, from.y * 0.6 + to.y * 0.4, (from.z + to.z) / 2, r * 0.72], [to.x, to.y, to.z, r * 0.45]], colour, 3), Surface.bark));

/** Cushions of a round crown, as [bearing, out, up, size] in tree heights: the big tree, its neighbour, the young one. */
const OAK = [
  [[0, 0.02, 0.84, 0.21], [0.5, 0.24, 0.66, 0.21], [2.1, 0.26, 0.6, 0.19], [3.6, 0.25, 0.7, 0.2], [5.0, 0.25, 0.58, 0.19]],
  [[0, 0.05, 0.79, 0.25], [1.6, 0.21, 0.6, 0.23], [4.2, 0.22, 0.62, 0.23]],
  [[0.4, 0.05, 0.76, 0.29], [3.2, 0.17, 0.56, 0.24]],
] as const;
/** A birch's crown climbs its stem in small upright cushions. */
const BIRCH = [
  [[0, 0.01, 0.92, 0.11], [0.8, 0.09, 0.77, 0.135], [3.4, 0.12, 0.69, 0.125], [5.2, 0.13, 0.58, 0.115], [2.1, 0.14, 0.53, 0.11]],
  [[0, 0.01, 0.89, 0.135], [1.2, 0.1, 0.72, 0.155], [4.2, 0.11, 0.57, 0.145]],
  [[0, 0.01, 0.85, 0.165], [2.6, 0.08, 0.6, 0.17]],
] as const;

/** A blossom tree spreads wide and flat. */
const BLOSSOM = [[[0, 0.03, 0.82, 0.2], [0.3, 0.29, 0.7, 0.19], [1.5, 0.34, 0.61, 0.17], [2.7, 0.28, 0.72, 0.19], [3.9, 0.35, 0.6, 0.18], [5.1, 0.3, 0.68, 0.19]]] as const;

type Crown = readonly (readonly [bearing: number, out: number, up: number, size: number])[];
type Size = 0 | 1 | 2;
type Grow = (out: Skins, h: number, size: Size, random: Rand) => void;

function crowned(crowns: readonly Crown[], bark: Bark, top: number, squash: Vector3, leaves: number, twig: number): Grow {
  return (out, h, size, random) => {
    const turn = random() * 6;
    const lean = new Vector3((random() - 0.5) * h * 0.09, 0, (random() - 0.5) * h * 0.09);
    const lumps = crowns[size]!.map(([a, o, y, r]): Lump => ({ c: new Vector3(Math.cos(a + turn) * o * h + lean.x, y * h, Math.sin(a + turn) * o * h + lean.z), r: r * h }));
    const fork = trunk(out, h, h * top, lean, bark, random);
    for (const { c } of lumps) branch(out, fork, c, h * bark.thick * twig, bark.groove);
    for (const l of lumps) cushion(out, l, leaves, random, squash, lumps);
    out.far.push(tag(limb([[0, -0.1, 0, h * bark.thick * 1.5], [fork.x, fork.y, fork.z, h * bark.thick * 0.8], [lumps[0]!.c.x, lumps[0]!.c.y, lumps[0]!.c.z, h * bark.thick * 0.4]], bark.ridge, 4), Surface.bark));
    for (const l of lumps) out.far.push(plainCushion(out, l, squash));
  };
}

/** Skirts of boughs, each folded along its ridge and hanging at the tip, over a straight stem. */
const fir: Grow = (out, h, size, random) => {
  trunk(out, h, h * 0.3, new Vector3(), { ridge: 0x9a6a4e, groove: 0x6d4836, sides: 8, thick: 0.045 }, random);
  const tiers = 6 - size;
  const k = new Color();
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers;
    const [y0, reach, tall] = [h * (0.17 + 0.7 * t), h * (0.29 * (1 - t) ** 0.85 + 0.035), h * (0.34 - 0.13 * t)];
    const boughs = 9 - Math.floor(i / 2);
    const turn = random() * 6;
    const [pos, col]: [number[], number[]] = [[], []];
    const apex = new Vector3(0, y0 + tall, 0);
    const under = new Vector3(0, y0 + tall * 0.42, 0);
    const hem = Array.from({ length: boughs * 2 }, (_, j) => {
      const a = turn + (j / (boughs * 2)) * Math.PI * 2;
      const tip = j % 2 === 0;
      const r = reach * (tip ? 0.94 + random() * 0.14 : 0.66);
      return new Vector3(Math.cos(a) * r, y0 + (tip ? -0.03 * h * random() : tall * 0.2), Math.sin(a) * r);
    });
    const n = new Vector3();
    const face = (a: Vector3, b: Vector3, c: Vector3, gain: number): void => {
      n.subVectors(b, a).cross(new Vector3().subVectors(c, a)).normalize();
      k.set(out.shade(n)).multiplyScalar(gain);
      for (const q of [a, b, c]) pos.push(q.x, q.y, q.z), col.push(k.r, k.g, k.b);
    };
    hem.forEach((p, j) => {
      const q = hem[(j + 1) % hem.length]!;
      face(apex, q, p, 0.93 + random() * 0.14);
      face(under, p, q, 0.8);
    });
    out.solid.push(tag(painted(pos, col), out.crown));
    // Fresh light needles at the tip of every bough.
    for (let j = 0; j < hem.length; j += 2) {
      const [p, l, r] = [hem[j]!, hem[(j + hem.length - 1) % hem.length]!, hem[j + 1]!];
      const on = (q: Vector3, u: number): Vector3 => p.clone().lerp(q, u).addScaledVector(SUN, 0.025);
      out.leaf(p.clone().multiplyScalar(1.03).setY(p.y - 0.02), on(l, 0.42).lerp(apex, 0.06), on(r, 0.42).lerp(apex, 0.06), new Vector3(p.x, reach, p.z), GREENS.fir[0], 1.05);
    }
  }
};

/** A dragon tree: a stout pale trunk forking and forking again into an umbrella of sword-leaved tufts. */
const dragontree: Grow = (out, h0, size, random) => {
  const h = h0 * 0.86;
  const bark = { ridge: 0xcdb398, groove: 0x9f8069, sides: 8, thick: 0.075 };
  const fork = trunk(out, h, h * 0.42, new Vector3((random() - 0.5) * 0.2, 0, (random() - 0.5) * 0.2), bark, random);
  const arms = [4, 3, 2][size]!;
  const turn = random() * 6;
  const flat = new Vector3(1, 0.5, 1);
  const tufts: Lump[] = [{ c: new Vector3(fork.x, h * 0.93, fork.z), r: h * 0.18 }];
  branch(out, fork, tufts[0]!.c, h * 0.045, bark.ridge);
  for (let i = 0; i < arms; i++) {
    const a = turn + (i / arms) * Math.PI * 2;
    const knee = new Vector3(fork.x + Math.cos(a) * h * 0.13, h * 0.6, fork.z + Math.sin(a) * h * 0.13);
    branch(out, fork, knee, h * 0.05, bark.ridge);
    for (const [da, o, y] of size ? [[0, 0.27, 0.8]] as const : [[-0.42, 0.33, 0.78], [0.42, 0.31, 0.83]] as const) {
      const c = new Vector3(fork.x + Math.cos(a + da) * h * o, h * (y + random() * 0.03), fork.z + Math.sin(a + da) * h * o);
      branch(out, knee, c, h * 0.034, bark.ridge);
      tufts.push({ c, r: h * (size ? 0.2 : 0.16) });
    }
  }
  out.far.push(tag(limb([[0, -0.1, 0, h * bark.thick * 1.5], [fork.x, fork.y, fork.z, h * bark.thick * 0.8]], bark.ridge, 4), Surface.bark));
  for (const t of tufts) {
    out.far.push(tag(limb([[fork.x, fork.y, fork.z, h * 0.045], [t.c.x, t.c.y, t.c.z, h * 0.02]], bark.ridge, 3), Surface.bark), plainCushion(out, t, flat));
    cushion(out, t, 0, random, flat, tufts);
    const [swords, phase] = [9, random() * 6];
    for (let i = 0; i < swords; i++) {
      const a = phase + (i / swords) * Math.PI * 2;
      const up = i % 3 === 0 ? 1.1 : 0.45;
      const dir = new Vector3(Math.cos(a), up, Math.sin(a)).normalize();
      const side = new Vector3(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(t.r * 0.13);
      const root = t.c.clone().addScaledVector(dir, t.r * 0.5);
      const tip = t.c.clone().addScaledVector(dir, t.r * (1.35 + random() * 0.25)).setY(t.c.y + dir.y * t.r * 1.15);
      for (const w of [-1, 1]) out.leaf(root.clone().add(new Vector3(0, t.r * 0.1, 0)), root.clone().addScaledVector(side, w), tip, new Vector3(dir.x, 1.5, dir.z), out.shade(new Vector3(dir.x * 0.6, 1, dir.z * 0.6).normalize()), w > 0 ? 0.9 : 1.1, true);
    }
  }
};

/** A palm: a ringed stem bowed to the light, arching fronds with cut edges, nuts under them. */
const palm: Grow = (out, h, size, random) => {
  const a0 = random() * 6;
  const bow = h * (0.1 + random() * 0.1);
  const at = (t: number): Vector3 => new Vector3(Math.cos(a0) * bow * t * t, h * 0.8 * t, Math.sin(a0) * bow * t * t);
  const r = h * 0.032;
  const rings = 7 - size;
  const path = Array.from({ length: rings }, (_, i) => [i / rings, (i + 0.86) / rings] as const).flatMap(([p, q], i) => [[p, i ? 0.82 : 1.9], [q, i ? 1.12 - i * 0.03 : 1.25]] as const);
  const stem = path.map(([t, k]) => Array.from({ length: 6 }, (_, i) => at(t).add(new Vector3(Math.cos((i / 6) * Math.PI * 2) * r * k, t ? 0 : -0.1, Math.sin((i / 6) * Math.PI * 2) * r * k))));
  out.solid.push(tag(skin(stem, (p, n) => (n.y < -0.35 ? 0x8a5f42 : Math.floor((p.y / (h * 0.8)) * rings) % 2 ? 0xc89a6a : 0xb98a5c), 'none'), Surface.bark));
  const head = at(1);
  for (let i = 0; i < 3; i++) out.solid.push(facet(new OctahedronGeometry(h * 0.03), 0x8a5a36, head.x + Math.cos(i * 2.1 + a0) * r * 1.5, head.y - h * 0.035, head.z + Math.sin(i * 2.1 + a0) * r * 1.5));
  const fronds = 10 - size;
  const solid = new Skins(GREENS.palm);
  for (let i = 0; i < fronds; i++) {
    const a = a0 + (i / fronds) * Math.PI * 2 + (random() - 0.5) * 0.25;
    const [reach, lift] = [h * (0.38 + random() * 0.06), i % 2 ? 0.1 : 0.2];
    const dir = new Vector3(Math.cos(a), 0, Math.sin(a));
    const side = new Vector3(-Math.sin(a), 0, Math.cos(a));
    const rib = [[0, 0], [0.34, lift], [0.7, lift * 0.75 - 0.03], [1, lift * 0.2 - 0.2]].map(([o, y]) => head.clone().addScaledVector(dir, reach * o!).setY(head.y + h * y!));
    for (const w of [-1, 1]) {
      const edge = (t: number, k: number): Vector3 => {
        const s = Math.min(2, Math.floor(t));
        return rib[s]!.clone().lerp(rib[s + 1]!, t - s).addScaledVector(side, w * k * h).add(new Vector3(0, -Math.abs(k) * h * 0.5, 0));
      };
      const gain = w > 0 ? 0.92 : 1.08;
      // Each half: three cut blades that point outwards along the rib.
      for (const [u0, u1, tip, k] of [[0.15, 1.15, 1.5, 0.085], [1, 2.05, 2.35, 0.095], [1.9, 2.95, 3, 0.05]] as const) solid.leaf(edge(u0, 0), edge(tip, k), edge(u1, 0), new Vector3(0, 1, 0), solid.shade(new Vector3(dir.x * 0.4 + side.x * w * 0.4, 1, dir.z * 0.4 + side.z * w * 0.4).normalize()), gain, true);
    }
  }
  out.solid.push(tag(painted(solid.pos, solid.col), out.crown));
};

const GROW: Readonly<Record<Species, Grow>> = {
  oak: crowned(OAK, { ridge: 0xa8734a, groove: 0x74492f, sides: 8, thick: 0.05 }, 0.5, new Vector3(1, 0.8, 1), 20, 0.6),
  birch: crowned(BIRCH, { ridge: 0xf3ece0, groove: 0x5b5148, sides: 6, thick: 0.028 }, 0.72, new Vector3(0.95, 1.12, 0.95), 14, 0.64),
  fir,
  dragontree,
  palm,
};

/** A fern: arching fronds, two halves each. */
function fern(x: number, z: number, r: number, random: Rand): BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const k = new Color();
  const n = 7;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + random() * 0.4;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const reach = r * (0.8 + random() * 0.4);
    const at = (o: number, up: number, w: number): [number, number, number] => [x + c * o * reach - s * w, up * r, z + s * o * reach + c * w];
    const [root, knee, tip] = [at(0.05, 0.02, 0), at(0.55, 0.72, 0), at(1.15, 0.38, 0)];
    for (const w of [-1, 1]) {
      const edge = at(0.7, 0.5, w * r * 0.19);
      k.set(w > 0 ? 0x63b45c : 0x3f9660).multiplyScalar(0.92 + random() * 0.16);
      for (const t of [[root, knee, edge], [edge, knee, tip]] as const) for (const q of w > 0 ? [t[0], t[2], t[1]] : t) pos.push(...q), col.push(k.r, k.g, k.b);
    }
  }
  return painted(pos, col);
}

/** Heights (m) of a grove's trees, in the order of its trunks. */
export const GROVE_H = [6.4, 4.7, 3.3] as const;

/** Three trees of one species as one group, old, middle and young, with a bush and ferns at their feet; `loose`: what may drop out far away. */
export interface Grove {
  readonly solid: BufferGeometry;
  readonly loose: BufferGeometry;
  /** The trees alone in few triangles, for far off and for their shadow. */
  readonly far: BufferGeometry | null;
  readonly trunks: readonly (readonly [number, number])[];
}

export function grove(species: Species, seed: number): Grove {
  const random = seededRandom(seed);
  const base = random() * Math.PI * 2;
  const spots = ([[0, 0, GROVE_H[0]], [2.5, 0, GROVE_H[1]], [2.3, 2, GROVE_H[2]]] as const).map(([d, da, h]) => [Math.cos(base + da) * d, Math.sin(base + da) * d, h] as const);
  const [solid, loose, far]: [BufferGeometry[], BufferGeometry[], BufferGeometry[]] = [[], [], []];
  spots.forEach(([x, z, h], i) => {
    const tree = new Skins(GREENS[species], !sheds(species));
    GROW[species](tree, h, i as Size, random);
    solid.push(...tree.solid.map((g) => g.translate(x, 0, z)));
    far.push(...tree.far.map((g) => g.translate(x, 0, z)));
    if (tree.pos.length) loose.push(tag(painted(tree.pos, tree.col), tree.foliage).translate(x, 0, z));
  });
  const [bx, bz] = [Math.cos(base + 3.6) * 1.9, Math.sin(base + 3.6) * 1.9];
  const bush = new Skins(GREENS.oak);
  const lumps: Lump[] = [{ c: new Vector3(bx, 0.42, bz), r: 0.8 }, { c: new Vector3(bx * 0.8 + 0.7, 0.3, bz * 0.8 - 0.5), r: 0.55 }];
  for (const l of lumps) cushion(bush, l, l.r > 0.6 ? 14 : 8, random, new Vector3(1, 0.8, 1), lumps);
  solid.push(...bush.solid);
  if (far.length) far.push(...lumps.map((l) => plainCushion(bush, l, new Vector3(1, 0.8, 1))));
  loose.push(tag(painted(bush.pos, bush.col), bush.foliage), ...[1.1, 3.0, 5.2].map((a) => fern(Math.cos(base + a) * 1.15, Math.sin(base + a) * 1.15, 0.62, random)));
  return { solid: swaying(bakeAo(join(solid), 0, 1.6, 0.34)), loose: swaying(join(loose)), far: far.length ? swaying(join(far)) : null, trunks: spots.map(([x, z]) => [x, z] as const) };
}

/** The blossom tree's height, how far its crown reaches and how high it hangs (m). */
export const BLOSSOM_TREE = { h: 7.4, reach: 3.1, hang: 3.9 } as const;
/** Its blossom from the sun's side to underneath, the colours its petals fall in. */
export const BLOSSOMS: Greens = [0xfff1f3, 0xffdfe5, 0xffd0d8, 0xffcdd2];

/** One old tree in full blossom. */
export function blossomTree(seed: number): Grove {
  const random = seededRandom(seed);
  const tree = new Skins(BLOSSOMS, true);
  crowned(BLOSSOM, { ridge: 0xa87862, groove: 0x7a5247, sides: 8, thick: 0.05 }, 0.46, new Vector3(1, 0.66, 1), 24, 0.6)(tree, BLOSSOM_TREE.h, 0, random);
  return { solid: swaying(bakeAo(join(tree.solid), 0, 1.6, 0.34)), loose: swaying(painted(tree.pos, tree.col)), far: swaying(join(tree.far)), trunks: [[0, 0]] };
}

/** Leafy bushes as at a grove's feet, one cushion per lump. */
export function bushes(lumps: readonly Lump[], seed: number): BufferGeometry {
  const random = seededRandom(seed);
  const out = new Skins(GREENS.oak);
  for (const l of lumps) cushion(out, l, 9, random, new Vector3(1, 0.82, 1), lumps);
  return join([...out.solid, tag(painted(out.pos, out.col), out.foliage)]);
}

/** Crowns move in the wind, more the higher they are. */
function swaying(g: BufferGeometry): BufferGeometry {
  const pos = g.getAttribute('position');
  const w = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) w[i] = Math.min(1.2, Math.max(0, pos.getY(i) - 0.3) ** 2 * 0.035);
  g.setAttribute('sway', new BufferAttribute(w, 1));
  return g;
}

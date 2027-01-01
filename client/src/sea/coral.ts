import { Color, Vector3, type BufferGeometry } from 'three';
import { facet, lathe } from '../world/landmarks/shapes';
import { limb, painted, skin, tag, type Paint } from '../world/loft';
import { CAMPUS } from '../world/look';
import { CORAL_TIP } from '../world/material-kit';
import { seededRandom } from '../world/random';
import { seaStone } from '../world/stones';
import { Surface } from '../world/surfaces';
import { mergeParts } from './creatures';

/** A part's own shades; the coral's colour multiplies them. */
const [BODY, DEEP, HOLLOW] = [0xffffff, 0xc4b8c8, 0x6a5878];
/** Tips and rims, where it grows: a code the scenery material turns into the coral's own pale (`material-kit.ts`). */
const TIP = new Color(1, 1, CORAL_TIP);

/** Paints the faces `pale` holds for in the growing tips' colour; `soft`: corner by corner, so a long face fades into it. */
function tipped(g: BufferGeometry, pale: (p: Vector3, n: Vector3) => boolean, soft = false): BufferGeometry {
  const [pos, nor, col] = [g.getAttribute('position'), g.getAttribute('normal'), g.getAttribute('color')];
  const [p, v, n] = [new Vector3(), new Vector3(), new Vector3()];
  for (let i = 0; i < pos.count; i += 3) {
    p.set(0, 0, 0);
    for (let k = 0; k < 3; k++) p.add(v.fromBufferAttribute(pos, i + k));
    p.divideScalar(3);
    n.fromBufferAttribute(nor, i);
    for (let k = 0; k < 3; k++) if (pale(soft ? v.fromBufferAttribute(pos, i + k) : p, n)) col.setXYZ(i + k, TIP.r, TIP.g, TIP.b);
  }
  return g;
}

/** A bough of antler coral 1 m high: it forks as it rises, each fork thinner and shorter than what bears it. */
function bough(seed: number, far: boolean): BufferGeometry {
  const rand = seededRandom(seed);
  const parts: BufferGeometry[] = [];
  const grow = (from: Vector3, way: number, out: number, up: number, r: number, depth: number): void => {
    const at = (k: number): Vector3 => new Vector3(from.x + Math.cos(way) * out * Math.sin(k * 1.57), from.y + up * k ** 1.25, from.z + Math.sin(way) * out * Math.sin(k * 1.57));
    const cuts = far ? (depth ? [0, 1] : [0, 0.6, 1]) : depth ? [0, 0.68, 1] : [0, 0.45, 0.8, 1];
    const tip = from.y + up * (depth ? 0.68 : 0.76);
    const path = cuts.map((k) => [...at(k).toArray(), r * (1 - 0.5 * k * k)] as [number, number, number, number]);
    parts.push(tipped(limb(path, depth ? BODY : (p) => (p.y < 0.12 ? DEEP : BODY), depth || far ? 3 : 4), (p) => p.y > tip, far));
    const forks = depth ? 0 : 3;
    const turn = rand() * 6.28;
    for (let i = 0; i < forks; i++) {
      const k = 0.22 + (i / 3) * 0.5 + rand() * 0.1;
      const a = turn + i * 2.4 + rand() * 0.5;
      const high = up * (1 - k) * (0.72 + rand() * 0.2);
      grow(at(k), a, high * (0.5 + rand() * 0.2), high, r * (0.85 - i * 0.1), depth + 1);
    }
  };
  grow(new Vector3(0, -0.15, 0), rand() * 6.28, 0.12, 1.15, 0.115, 0);
  return mergeParts(parts);
}

/** A sea fan 1 m high on a short stalk, pleated along its ribs, its rim pale and scalloped. */
function fan(far: boolean): BufferGeometry {
  const ribs = far ? 5 : 9;
  const [pos, col]: [number[], number[]] = [[], []];
  const body = new Color(BODY).toArray();
  const deep = new Color(DEEP).toArray();
  const at = (i: number, k: number): number[] => {
    const a = (i / ribs - 0.5) * 2.5;
    const r = k * (0.86 + 0.14 * Math.cos(a * 1.3)) * (k === 1 && !far ? (i % 2 ? 1.04 : 0.95) : 1);
    return [Math.sin(a) * r * 0.62, 0.14 + Math.cos(a) * r * 0.84 + (1 - Math.cos(a)) * 0.12 * k, (i % 2 ? 0.035 : -0.035) * k + Math.sin(a) ** 2 * 0.16 * k];
  };
  const both = (c: readonly number[], a: number[], b: number[], d: number[]): void => {
    pos.push(...a, ...b, ...d, ...a, ...d, ...b);
    for (let i = 0; i < 6; i++) col.push(...c);
  };
  for (let i = 0; i < ribs; i++) {
    const c = i % 2 ? body : deep;
    both(c, at(i, 0), at(i, 0.86), at(i + 1, 0.86));
    both(TIP.toArray(), at(i, 0.86), at(i, 1), at(i + 1, 1)), both(TIP.toArray(), at(i, 0.86), at(i + 1, 1), at(i + 1, 0.86));
  }
  return mergeParts([painted(pos, col), limb([[0, -0.2, 0, 0.07], [0, 0.3, 0, 0.035]], DEEP, 3)]);
}

/** A shelf coral 1 m in radius: a frilled plate on its foot, rim pale. */
function shelf(far: boolean): BufferGeometry {
  if (far) return mergeParts([tipped(limb([[0, -0.9, 0, 0.24], [0, -0.2, 0, 0.3], [0, 0.05, 0, 1], [0, 0.1, 0, 0.68]], (_, n) => (n.y > 0.5 ? BODY : DEEP), 6), (p, n) => n.y > 0.5 && Math.hypot(p.x, p.z) > 0.75)]);
  const g = lathe([[0.22, -0.9], [0.3, -0.2], [1, 0.05], [0.72, 0.1], [0, 0.03]].map(([r, y]) => [r!, y!]), 12, BODY, 0, 0, 0, false);
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const [x, z] = [pos.getX(i), pos.getZ(i)];
    const k = Math.max(0, Math.hypot(x, z) - 0.5) * Math.sin(Math.atan2(z, x) * 4);
    pos.setXYZ(i, x * (1 + k * 0.2), pos.getY(i) + k * 0.2, z * (1 + k * 0.2));
  }
  facet(g, BODY);
  const [col, under] = [g.getAttribute('color'), new Color(DEEP)];
  for (let i = 0; i < pos.count; i++) if (g.getAttribute('normal').getY(i) < 0.1) col.setXYZ(i, under.r, under.g, under.b);
  return mergeParts([tag(tipped(g, (p, n) => n.y >= 0.1 && Math.hypot(p.x, p.z) > 0.76), Surface.metal)]);
}

/** A sponge's tube 1 m high, open and pale at its mouth. */
function tube(far: boolean): BufferGeometry {
  const ring = (r: number, y: number): Vector3[] => Array.from({ length: far ? 4 : 5 }, (_, i, a = (i / (far ? 4 : 5)) * 6.283) => new Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
  const paint: Paint = (p, n) => (!far && n.y > 0.99 && p.y > 1.02 ? HOLLOW : BODY);
  return mergeParts([tipped(skin(far ? [ring(0.13, -0.2), ring(0.19, 1)] : [ring(0.13, -0.2), ring(0.14, 0.55), ring(0.19, 1), ring(0.13, 1.03)], paint, 'last'), (p, n) => !far && n.y > 0.5 && p.y < 1.025)]);
}

/** A brain coral 1 m in radius: a dome of winding ridges with dark grooves between. */
function brain(far: boolean): BufferGeometry {
  if (far) return mergeParts([limb([[0, -0.3, 0, 0.95], [0, 0.35, 0, 0.9], [0, 0.78, 0, 0.42]], BODY, 6)]);
  const ridges = 6;
  const ring = (r: number, y: number, wind: number): Vector3[] => Array.from({ length: ridges * 3 }, (_, i) => {
    const a = ((i + wind + (i % 3 === 0 ? 0 : i % 3 === 1 ? -0.25 : 0.25)) / (ridges * 3)) * 6.283;
    const k = i % 3 === 0 ? 0.86 : 1;
    return new Vector3(Math.cos(a) * r * k, y * (i % 3 === 0 ? 0.93 : 1), Math.sin(a) * r * k);
  });
  const rings = [ring(1, -0.25, 0), ring(0.92, 0.42, 1.2), ring(0.45, 0.8, 0)];
  const g = skin(rings, BODY, 'last');
  const [col, dark] = [g.getAttribute('color'), new Color(DEEP)];
  // Six faces to a ridge, ring by ring: its crown stays light, both flanks are dark.
  for (let t = 0; t < ridges * 3 * 2 * 2; t++) if (Math.floor(t / 2) % 3 !== 1) for (let k = 0; k < 3; k++) col.setXYZ(t * 3 + k, dark.r, dark.g, dark.b);
  return mergeParts([g]);
}

export const SHAPES = {
  stone: () => mergeParts([seaStone(CAMPUS.palette, 0.66, 0.3, 5, { sides: 7, wet: 0.15, plain: true })]),
  bough1: (far: boolean) => bough(11, far),
  bough2: (far: boolean) => bough(5, far),
  bough3: (far: boolean) => bough(23, far),
  fan, shelf, tube, brain,
} as const;
export type Shape = keyof typeof SHAPES;

/** One piece of a coral, from the middle of its clump at the waterline: leant by `lean` rad towards its own +z, which `yaw` turns. */
export interface Part {
  readonly shape: Shape;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly lean: number;
  readonly wide: number;
  readonly high: number;
  readonly colour: Color;
}

/** The colours that grow together on one island; sections in a row take the next set, so neighbours here look different. */
const PALETTES = [
  [0xff6f68, 0xffa64d, 0xb46ad6],
  [0x8f6be8, 0xff86b8, 0xffc83d],
  [0xff8a3d, 0xe8508f, 0xffd25a],
  [0xf7609e, 0xa8d843, 0x7f7cf0],
  [0xffc23d, 0xf4702f, 0x5f8af5],
  [0xfff1dc, 0xe5484d, 0xff8fb0],
] as const;
export const KINDS = ['antler', 'tubes', 'shelves', 'fans', 'brain'] as const;
export type Kind = (typeof KINDS)[number];
const WHITE = new Color(1, 1, 1);

/** Grows one clump: its leading coral on a stone awash, and one or two smaller ones of other kinds at its foot. */
export function growCoral(seed: number, palette: number, lead: Kind): Part[] {
  const rand = seededRandom(seed);
  const between = (a: number, b: number): number => a + rand() * (b - a);
  const parts: Part[] = [];
  const colours = [...PALETTES[palette % PALETTES.length]!];
  const draw = <T>(from: T[]): T => from.splice(Math.floor(rand() * from.length), 1)[0]!;
  const colony = (kind: Kind, x: number, z: number, k: number, way: number): void => {
    const base = new Color(draw(colours));
    const y = 0.16;
    const add = (shape: Shape, dx: number, dz: number, up: number, yaw: number, lean: number, wide: number, high: number): void =>
      void parts.push({ shape, x: x + dx, y: y + up, z: z + dz, yaw, lean, wide, high, colour: base.clone().multiplyScalar(between(0.86, 1)) });
    if (kind === 'antler') {
      const n = Math.round(between(3, 5) * k);
      const high = between(1.05, 1.5) * k;
      const wide = high * between(0.9, 1.35);
      const turn = rand() * 6.28;
      const splay = between(0.3, 0.55);
      add(draw(['bough1', 'bough2', 'bough3']), 0, 0, 0, rand() * 6.28, between(0, 0.12), wide, high);
      for (let i = 0; i < n; i++) {
        const a = turn + ((i + between(-0.15, 0.15)) / n) * 6.28;
        const s = between(0.6, 0.85);
        add(draw(['bough1', 'bough2', 'bough3']), Math.sin(a) * 0.1, Math.cos(a) * 0.1, 0, a, splay * between(0.8, 1.15), wide * (s + 0.1), high * s);
      }
    } else if (kind === 'tubes') {
      const n = Math.round(between(3.6, 6.4) * k);
      const high = between(0.85, 1.3) * k;
      const wide = between(0.9, 1.25) * (0.5 + k / 2);
      const turn = rand() * 6.28;
      for (let i = 0; i < n; i++) {
        const [a, r] = [turn + i * 2.4, 0.2 * Math.sqrt(i) * wide * 1.15];
        add('tube', Math.sin(a) * r, Math.cos(a) * r, 0, a, 0.04 + r * 0.35, wide * between(0.85, 1.1), high * (1 - i * 0.11) * between(0.85, 1.05));
      }
    } else if (kind === 'shelves') {
      const n = Math.max(1, Math.round(between(1.6, 3.4) * k));
      let [r, up, a] = [between(0.6, 0.76) * k, 0.3, way];
      for (let i = 0; i < n; i++) {
        const off = i ? r * 0.35 : 0;
        add('shelf', Math.sin(a) * off, Math.cos(a) * off, up, a, between(0.05, 0.2), r, r * between(0.9, 1.1));
        a += between(1.8, 2.8);
        up += between(0.24, 0.34) * (0.5 + k / 2);
        r *= between(0.68, 0.82);
      }
    } else if (kind === 'fans') {
      // Each faces another way, so one always shows its width.
      const n = Math.round(between(1.6, 3.4) * (k + 1) / 2);
      const face = rand() * 6.28;
      const high = between(1.05, 1.45) * k;
      for (let i = 0; i < n; i++) {
        const a = face + i * between(1.9, 2.3);
        const s = 1 - i * between(0.14, 0.2);
        add('fan', Math.sin(a) * 0.13 * k, Math.cos(a) * 0.13 * k, 0, a, between(0.05, 0.25), high * s * between(0.95, 1.2), high * s);
      }
    } else {
      const r = between(0.44, 0.58) * k;
      add('brain', 0, 0, 0, rand() * 6.28, between(0, 0.12), r, r * between(0.95, 1.25));
      if (k > 0.8 || rand() < 0.5) {
        const a = way + between(-0.8, 0.8);
        const s = between(0.45, 0.65);
        add('brain', Math.sin(a) * r * 1.2, Math.cos(a) * r * 1.2, -0.04, rand() * 6.28, 0.1, r * s, r * s);
      }
    }
  };
  parts.push({ shape: 'stone', x: 0, y: 0, z: 0, yaw: rand() * 6.28, lean: 0, wide: between(0.9, 1.15), high: between(0.9, 1.2), colour: WHITE });
  const others = KINDS.filter((k) => k !== lead);
  const way = rand() * 6.28;
  colony(lead, -Math.sin(way) * 0.16, -Math.cos(way) * 0.16, 1, way + 3.14);
  const first = way + between(-0.3, 0.3);
  colony(draw(others), Math.sin(first) * 0.64, Math.cos(first) * 0.64, between(0.5, 0.68), first);
  if (rand() < 0.7) {
    const second = first + (rand() < 0.5 ? 1 : -1) * between(1.5, 2.1);
    colony(draw(others), Math.sin(second) * 0.66, Math.cos(second) * 0.66, between(0.4, 0.55), second);
  }
  return parts;
}

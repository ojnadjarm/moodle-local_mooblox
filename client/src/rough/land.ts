import { BufferAttribute, BufferGeometry, Color, ExtrudeGeometry, Path, Shape, Vector3 } from 'three';
import { DECK_Y, WATER_Y } from '../world/dressing';
import { facet, rock } from '../world/landmarks/shapes';
import { lawnColour } from '../world/lawn-colour';
import type { Circle } from '../world/layout';
import type { LookPalette } from '../world/look';
import { seededRandom } from '../world/random';
import { Surface } from '../world/surfaces';
import { rippleCode, splashCode, streamCode } from '../world/water-motion';
import { block, limb, painted, skin, tag, type Paint } from './loft';

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const WATER = 0x4fbfd4;
const FALL = 0xc4f0f2;

/** An island seen from its port: `u` metres from the middle towards the port, `v` to the right as you sail in. */
export class Frame {
  readonly ux: number;
  readonly uz: number;
  readonly yaw: number;
  constructor(readonly c: Circle, entry: number) {
    this.ux = Math.cos(entry);
    this.uz = Math.sin(entry);
    this.yaw = Math.atan2(this.ux, this.uz);
  }
  at(u: number, v: number, y = 0): Vector3 {
    return new Vector3(this.c.x + this.ux * u + this.uz * v, y, this.c.z + this.uz * u - this.ux * v);
  }
}

/** How the activities stand on an island of `radius`: on an arc open to the port, each on its own bearing from the gate. */
export interface Fan {
  readonly off: number;
  readonly r: number;
  /** Angle between neighbours, and half the whole arc. */
  readonly step: number;
  readonly half: number;
}
const FAN_MAX = 8;
export function fanOf(count: number, radius: number): Fan | null {
  if (count < 2 || count > FAN_MAX) return null;
  const r = Math.max(9, ((count - 1) * 6.8) / 2.6);
  const step = 6.8 / r;
  return { off: r - 0.28 * radius, r, step, half: (step * (count - 1)) / 2 };
}
/** Point on the fan's arc (or `inner` metres inside it) at `t` from its middle. */
export const fanPoint = (f: Fan, t: number, inner = 0): [number, number] => [f.off - (f.r - inner) * Math.cos(t), (f.r - inner) * Math.sin(t)];
/** Walk half width's worth in front of the props. */
export const FAN_WALK = 4.3;

const bump = (d: number, at: number, w: number): number => Math.exp(-((wrap(d - at) / w) ** 2));
/** Bearing of the sleeping beast's hill: behind the props, left of the gate as you sail in. */
export const HILL = -2.38;
/** Extra land (m) past the round rim at bearing `d` from the port: a hill behind, two headlands, bays between; none by the port. */
export function headland(d: number, radius: number): number {
  const k = Math.min(1, radius / 26);
  const open = Math.min(1, Math.max(0, (Math.abs(d) - 0.78) / 0.4));
  return open * k * (8 * bump(d, HILL, 0.46) + 4.6 * bump(d, 1.42, 0.2) + 4 * bump(d, -1.62, 0.24) + 0.7 * (1 + Math.sin(d * 5 + radius)));
}
/** Discs the water's shore follows besides the island's own. */
export function headlandDiscs(f: Frame): Circle[] {
  const r = f.c.radius;
  return [HILL, 1.42, -1.62].map((d) => {
    const out = headland(d, r);
    const own = d === HILL ? r * 0.5 : 4;
    const at = f.at(Math.cos(d) * (r + out - own), Math.sin(d) * (r + out - own));
    return { x: at.x, z: at.z, radius: own };
  });
}

/** The island's edge as one skin: the lawn runs out into headlands, hangs over in ragged turf, and falls in broad cut faces to a beach. */
export function coast(f: Frame, p: LookPalette, low: boolean): BufferGeometry[] {
  const R = f.c.radius;
  const rand = seededRandom(Math.round(f.c.x * 73 + f.c.z * 131) ^ 0x2886);
  const n = Math.round(R * (low ? 2 : 2.7));
  const cols = Array.from({ length: n }, (_, i) => {
    const d = ((i + (rand() - 0.5) * 0.55) / n) * Math.PI * 2 - Math.PI;
    const o = headland(d, R);
    const out = i % 2 ? 0.75 + rand() * 0.5 : -0.1 + rand() * 0.25;
    const drip = 0.25 + rand() ** 2 * 1.3;
    const rise = Math.min(1, o / 5) * 1.7;
    const bay = 1.7 + 3.4 * (bump(d, 0.98, 0.17) + bump(d, 2.15, 0.3) + bump(d, -2.4, 0.3));
    const at = (r: number, y: number) => f.at(Math.cos(d) * r, Math.sin(d) * r, y);
    const e = R + o;
    return {
      top: [at(R - 0.7, -0.03), at(R + o * 0.45, rise * 0.75), at(e + 0.05, rise), at(e + 0.4, rise - 0.28), at(e + 0.32 + out * 0.4, rise - 0.3 - drip)],
      wall: [at(e - 0.2, rise - 0.3), at(e + out * 0.75, -0.55 - rand() * 0.3), at(e + 0.2 + out, -1.7 - rand() * 0.4), at(e + 0.75 + out * 0.6, -1.95 - rand() * 0.2), at(e + 0.95 + out, WATER_Y - 0.5)],
      sand: [at(e - 0.4, WATER_Y + 0.75), at(e + bay * 0.6, WATER_Y + 0.32), at(e + bay + 0.9, WATER_Y - 0.25)],
    };
  });
  const mid = new Vector3(f.c.x, 0, f.c.z);
  const k = new Color();
  const strip = (rows: (c: (typeof cols)[number]) => readonly Vector3[], colour: (row: number, c: Vector3, n: Vector3, i: number) => Color): BufferGeometry => {
    const pos: number[] = [];
    const col: number[] = [];
    const [e1, e2, nn, cc] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
    for (let i = 0; i < n; i++) {
      const [a, b] = [rows(cols[i]!), rows(cols[(i + 1) % n]!)];
      for (let r = 0; r + 1 < a.length; r++) {
        const quad = (i + r) % 2 ? [[a[r]!, b[r]!, b[r + 1]!], [a[r]!, b[r + 1]!, a[r + 1]!]] : [[a[r]!, b[r]!, a[r + 1]!], [b[r]!, b[r + 1]!, a[r + 1]!]];
        for (let [x, y, z] of quad as [Vector3, Vector3, Vector3][]) {
          nn.crossVectors(e1.subVectors(y, x), e2.subVectors(z, x)).normalize();
          cc.copy(x).add(y).add(z).divideScalar(3);
          const outward = nn.y * 0.6 + (nn.x * (cc.x - mid.x) + nn.z * (cc.z - mid.z)) / R;
          if (outward < 0) [y, z] = [z, y], nn.negate();
          for (const q of [x, y, z]) {
            pos.push(q.x, q.y, q.z);
            colour(r, r < 2 ? q : cc, nn, i);
            col.push(k.r, k.g, k.b);
          }
        }
      }
    }
    return painted(pos, col);
  };
  const turf = strip((c) => c.top, (r, q) => (r < 2 ? lawnColour(p, q.x, q.z, k) : k.set(p.grassLight)));
  const shade = cols.map(() => (rand() - 0.5) * 0.09);
  const wall = strip((c) => c.wall, (r, _, nn, i) => k.set(r === 0 ? p.dirtDark : nn.y > 0.55 ? p.sand : r < 2 ? p.cliffHigh : p.cliffLow).offsetHSL(0, 0, r > 2 ? shade[i]! - 0.05 : shade[i]!));
  const sand = strip((c) => c.sand, (r) => k.set(r ? 0xe9cf98 : p.sand));
  return [tag(turf, Surface.grass), tag(wall, Surface.rock), tag(sand, Surface.sand)];
}

/** Points along a smooth line through `pts` about `step` m apart, each with its half width. */
function smooth(pts: readonly (readonly [number, number, number])[], step: number): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const [a, b, c, d] = [pts[Math.max(0, i - 1)]!, pts[i]!, pts[i + 1]!, pts[Math.min(pts.length - 1, i + 2)]!];
    const n = Math.max(2, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      out.push([0, 1, 2].map((j) => 0.5 * (2 * b[j]! + (c[j]! - a[j]!) * t + (2 * a[j]! - 5 * b[j]! + 4 * c[j]! - d[j]!) * t * t + (3 * b[j]! - a[j]! - 3 * c[j]! + d[j]!) * t ** 3)) as [number, number, number]);
    }
  }
  out.push([...pts[pts.length - 1]!] as [number, number, number]);
  return out;
}

/** Where the stream runs, in the island's frame: [u, v, half width]; the walk crosses it at `bridge`, ducks live on `pond`. */
export interface Stream {
  readonly line: readonly (readonly [number, number, number])[];
  readonly bridge: { readonly u: number; readonly turn: number };
  readonly pond: { readonly u: number; readonly v: number; readonly r: number };
  readonly ford: { readonly u: number; readonly v: number };
}
/** From the spring between the guardian's paws, through a gap in the fan, under the entry walk and over the rim beside the port. */
export function streamOf(f: Fan, count: number, radius: number, spring: readonly [number, number]): Stream {
  const gap = -f.step * (count % 2 ? 0.5 : 1);
  const g = fanPoint(f, gap);
  const w = fanPoint(f, gap, FAN_WALK);
  const ub = radius * 0.47;
  const pond = { u: (w[0] + ub) * 0.5 - 0.6, v: Math.max(-f.r * 0.52, w[1] - 0.6), r: 2.3 };
  const end = 11.2;
  const eu = Math.sqrt((radius - 0.3) ** 2 - end * end);
  const line = smooth([[spring[0], spring[1], 1.2], [(spring[0] + g[0]) / 2 - 0.5, (spring[1] + g[1]) / 2, 0.9], [g[0], g[1], 0.75], [w[0], w[1], 0.75], [pond.u, pond.v, 1.5], [ub - 1.7, -2.7, 1.0], [ub, 0, 0.95], [ub + 1.4, 3, 1.0], [(ub + 1.4 + eu) / 2 + 0.6, 7.6, 1.1], [eu, end, 1.35]], 1.5);
  return { line, bridge: { u: ub, turn: 0 }, pond, ford: { u: w[0], v: w[1] } };
}

/** The stream lying on the lawn: a stone lip, shallow water, and its fall over the rim with a foam foot. */
export function streamParts(f: Frame, s: Stream, p: LookPalette): BufferGeometry[] {
  const side = s.line.map((_, i) => {
    const a = s.line[Math.max(0, i - 1)]!;
    const b = s.line[Math.min(s.line.length - 1, i + 1)]!;
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l] as const;
  });
  const at = (i: number, k: number, y: number): Vector3 => f.at(s.line[i]![0] + side[i]![0] * k, s.line[i]![1] + side[i]![1] * k, y);
  const flat = (k0: number, k1: number, add: number, y: number, colour: number): BufferGeometry => {
    const pos: number[] = [];
    const col: number[] = [];
    const c = new Color(colour);
    for (let i = 0; i + 1 < s.line.length; i++) {
      const [w0, w1] = [s.line[i]![2] + add, s.line[i + 1]![2] + add];
      const [a, b, d, e] = [at(i, k0 * w0, y), at(i, k1 * w0, y), at(i + 1, k1 * w1, y), at(i + 1, k0 * w1, y)];
      for (const t of [[a, b, d], [a, d, e]]) {
        const up = (t[1]!.x - t[0]!.x) * (t[2]!.z - t[0]!.z) - (t[1]!.z - t[0]!.z) * (t[2]!.x - t[0]!.x);
        for (const q of up > 0 ? [t[0]!, t[2]!, t[1]!] : t) pos.push(q.x, q.y, q.z), col.push(c.r, c.g, c.b);
      }
    }
    return painted(pos, col);
  };
  const out: BufferGeometry[] = [tag(flat(-1, 1, 0.34, 0.035, p.sand), Surface.sand), tag(flat(-1, 1, 0, 0.05, 0x86dbe0), Surface.plain)];
  const pondAt = f.at(s.pond.u, s.pond.v);
  const deep = flat(-0.62, 0.62, 0, 0.058, WATER);
  out.push(rippleCode(tag(deep, Surface.plain), pondAt.x, pondAt.z, 0));
  // Bank stones, never a row: pairs and singles.
  const rand = seededRandom(Math.round(f.c.x * 7 + f.c.z * 3));
  for (let i = 2; i < s.line.length - 1; i++) {
    if (rand() < 0.45) continue;
    const k = rand() < 0.5 ? -1 : 1;
    const q = at(i, k * (s.line[i]![2] + 0.3), 0.08);
    if (Math.abs(s.line[i]![0] - s.bridge.u) < 2.6 && Math.abs(s.line[i]![1]) < 2.4) continue;
    out.push(tag(rock(0.22 + rand() * 0.24, rand() < 0.5 ? p.rock : p.stoneDark, q.x, q.y, q.z, 0.65), Surface.rock));
  }
  // The fall: from the lip out and down to the sea.
  const last = s.line.length - 1;
  const w = s.line[last]![2];
  const drop = [[0, 0.05], [0.8, -0.02], [1.35, -0.5], [1.75, -1.6], [2.0, WATER_Y]] as const;
  const d = [s.line[last]![0], s.line[last]![1]] as const;
  const l = Math.hypot(...d);
  const row = (k: number, [o, y]: readonly [number, number]): Vector3 => f.at(d[0] + (d[0] / l) * o + (-d[1] / l) * k, d[1] + (d[1] / l) * o + (d[0] / l) * k, y);
  for (const [k0, k1, colour, o] of [[-w, w, 0x86dbe0, 0], [-w * 0.55, -w * 0.05, FALL, 0.05], [w * 0.2, w * 0.7, 0xf2fdfd, 0.05]] as const) {
    const rings = drop.map(([a, y]) => [row(k0, [a + o, y]), row(k1, [a + o, y]), row(k1, [a + o - 0.04, y - 0.02]), row(k0, [a + o - 0.04, y - 0.02])]);
    out.push(streamCode(tag(skin(rings, colour), Surface.plain), 0.05, WATER_Y));
  }
  for (const [k, o, r] of [[-0.9, 2.2, 0.5], [0.1, 2.5, 0.65], [1.0, 2.15, 0.45]] as const) {
    const q = row(k, [o, 0]);
    out.push(splashCode(tag(rock(r, 0xf2fdfd, q.x, WATER_Y + 0.02, q.z, 0.45), Surface.plain), WATER_Y, WATER_Y + 0.4));
  }
  return out;
}

/** A small humpback stone bridge over the stream, along the entry walk; the ford's slabs carry the arc walk over it. */
export function bridgeParts(f: Frame, s: Stream, p: LookPalette): BufferGeometry[] {
  const out: BufferGeometry[] = [];
  const { u: ub } = s.bridge;
  const half = 3.1;
  const rise = 0.75;
  const wide = 1.55;
  const top = (t: number): number => 0.1 + rise * (1 - (t / half) ** 2);
  const place = (g: BufferGeometry): void => void out.push(g.rotateY(f.yaw).translate(...f.at(ub, 0).toArray()));
  const n = 9;
  for (let k = 0; k < n; k++) {
    const [a, b] = [-half + (2 * half * k) / n, -half + (2 * half * (k + 1)) / n];
    const tone: Paint = (_, m) => (m.y > 0.5 ? (k % 2 ? 0xf0dfc0 : p.trim) : p.trimShade);
    place(tag(skin([a, b - 0.05].map((t) => [[-wide, top(t)], [wide, top(t)], [wide, top(t) - 0.2], [-wide, top(t) - 0.2]].map(([x, y]) => new Vector3(x!, Math.max(0, y!), t))), tone), Surface.paving));
    for (const x of [-1, 1]) {
      const h = 0.52 + (k === 0 || k === n - 1 ? 0.22 : 0);
      place(tag(skin([a, b - 0.05].map((t) => [[x * wide - 0.18, top(t) + h], [x * wide + 0.18, top(t) + h], [x * wide + 0.22, top(t) - 0.12], [x * wide - 0.22, top(t) - 0.12]].map(([q, y]) => new Vector3(q!, y!, t))), k % 2 ? p.stone : p.stoneDark), Surface.rock));
    }
  }
  const cheek = new Shape();
  cheek.moveTo(-half, 0);
  for (let k = 0; k <= 8; k++) cheek.lineTo(-half + (2 * half * k) / 8, top(-half + (2 * half * k) / 8) - 0.05);
  cheek.lineTo(half, 0);
  cheek.lineTo(1.35, 0);
  cheek.absellipse(0, 0, 1.35, 0.52, 0, Math.PI, false);
  cheek.closePath();
  for (const x of [-1, 1]) place(tag(facet(new ExtrudeGeometry(cheek, { depth: 0.2, bevelEnabled: false, curveSegments: 6 }).rotateY(-Math.PI / 2).translate(x * wide + 0.1, 0, 0), p.stoneDark), Surface.rock));
  return out;
}

/** A sea arch off the headland with a turf cap, and rocks in twos and threes at the headlands' feet. */
export function seaRocks(f: Frame, p: LookPalette): BufferGeometry[] {
  const R = f.c.radius;
  const k = Math.min(1, R / 26);
  const out: BufferGeometry[] = [];
  const d = 1.42;
  const r = R + headland(d, R) + 6.5 * k;
  const c = f.at(Math.cos(d) * r, Math.sin(d) * r, 0);
  const stone: Paint = (q, m) => (m.y > 0.6 && q.y > WATER_Y + 4 ? p.grass : q.y > WATER_Y + 3.4 ? p.cliffHigh : q.y < WATER_Y + 0.7 ? p.dirtDark : p.cliffLow);
  const arch = limb([[-4.2, -4, 0, 1.9], [-3.6, -1.4, 0.2, 1.5], [-2.4, 1.0, 0, 1.45], [0, 2.1, -0.1, 1.25], [2.2, 1.2, 0, 1.3], [3.1, -1.2, 0.2, 1.2], [3.5, -4, 0, 1.6]], stone, 7);
  out.push(tag(arch.scale(k, k, k).rotateY(f.yaw + 0.5).translate(c.x, 0, c.z), Surface.rock));
  const rand = seededRandom(Math.round(f.c.x + f.c.z * 5));
  for (const [b, o] of [[1.2, 1.4], [1.62, 1.9], [-1.38, 1.6], [-1.86, 1.7], [2.7, 2], [-2.75, 1.8]] as const) {
    for (let i = 0; i < 2; i++) {
      const a = b + i * 0.045;
      const q = R + headland(a, R) + o + i * 0.9;
      const at = f.at(Math.cos(a) * q, Math.sin(a) * q);
      out.push(tag(rock((i ? 0.6 : 1.25) * (0.8 + rand() * 0.4), i ? p.rock : p.cliffLow, at.x, WATER_Y + 0.15, at.z, 0.7), Surface.rock));
    }
  }
  return out;
}

/** A quay that stands on arches: the sea runs in under it. Its own frame is the port's (u out, v across), returned in the world. */
export function quayParts(at: (u: number, v: number) => { x: number; z: number }, yaw: number, half: number, back: number, front: number, p: LookPalette): BufferGeometry[] {
  const out: BufferGeometry[] = [];
  const top = DECK_Y;
  const foot = WATER_Y - 0.6;
  const place = (g: BufferGeometry): void => void out.push(g.rotateY(yaw).translate(at(0, 0).x, 0, at(0, 0).z));
  const arches = [-1, 1].map((s) => s * 3.75);
  const [w, spring] = [1.5, WATER_Y + 0.85];
  const face = new Shape();
  face.moveTo(-half, foot), face.lineTo(half, foot), face.lineTo(half, top), face.lineTo(-half, top), face.closePath();
  for (const v of arches) {
    const hole = new Path();
    hole.moveTo(v - w, foot + 0.02), hole.lineTo(v - w, spring);
    hole.absarc(v, spring, w, Math.PI, 0, true);
    hole.lineTo(v + w, foot + 0.02), hole.closePath();
    face.holes.push(hole);
  }
  // Local x runs along v, z along u.
  place(tag(facet(new ExtrudeGeometry(face, { depth: front - back - 0.3, bevelEnabled: false, curveSegments: 5 }).translate(0, 0, back), 0xe6d3b2), Surface.brick));
  for (const v of arches) {
    for (let k = 0; k < 9; k++) {
      const a = ((k + 0.5) / 9) * Math.PI;
      const g = block(0.62, 0.46, 0.5, k % 2 ? p.trim : p.stoneDark, 0, 0, 0, k === 4 ? 0.8 : 1).scale(k === 4 ? 1.35 : 1, k === 4 ? 1.15 : 1, 1).rotateZ(a - Math.PI / 2);
      place(tag(g.translate(v + Math.cos(a) * (w + 0.22), spring + Math.sin(a) * (w + 0.22), front - 0.2), Surface.rock));
    }
  }
  for (const s of [-1, 1]) {
    for (let k = 0; k < 6; k++) place(tag(block(k % 2 ? 0.7 : 1.0, 0.56, 0.7, k % 2 ? p.stoneDark : p.trim, s * (half - (k % 2 ? 0.3 : 0.45)), foot + 0.3 + k * 0.6, front - 0.25), Surface.rock));
  }
  return out;
}

/** The gate: an old boat turned over on two posts, its keel for a ridge. Local x across the walk, y from the quay. */
export function gateParts(half: number, y: number, accent: number, p: LookPalette): BufferGeometry[] {
  const long = 4.1;
  const hull = Array.from({ length: 9 }, (_, i) => {
    const t = -1 + i / 4;
    const beam = 1.25 * Math.sqrt(Math.max(0.03, 1 - Math.abs(t) ** 2.4));
    const low = y - 0.4 * t * t;
    const high = y + 1.45 - 1.25 * t * t * t * t;
    return [[beam, low], [beam * 1.02, low + 0.28], [beam * 0.82, low + (high - low) * 0.62], [0.12, high], [-0.12, high], [-beam * 0.82, low + (high - low) * 0.62], [-beam * 1.02, low + 0.28], [-beam, low]].map(([z, yy]) => new Vector3(t * long, yy!, z!));
  });
  const planks: Paint = (q, m) => {
    const up = (q.y - y + 0.4 * (q.x / long) ** 2) / (1.45 - 0.85 * (q.x / long) ** 4);
    return m.y < -0.4 ? p.woodDark : up < 0.3 ? 0x2f7fc4 : up < 0.62 ? 0xfdf6e6 : accent;
  };
  const out = [skin(hull, planks)];
  out.push(...Array.from({ length: 8 }, (_, i) => {
    const t = -1 + (i + 0.5) / 4;
    return tag(block(1.02, 0.2, 0.2, p.woodDark, 0, 0, 0).rotateZ(-1.2 * t * t * t).translate(t * long, y + 1.47 - 1.25 * t * t * t * t, 0), Surface.wood);
  }));
  // Two oars crossed over the bow side, and braces from the posts.
  for (const s of [-1, 1]) {
    out.push(tag(limb([[s * half, y - 1.1, 0, 0.09], [s * (half + 1.1), y - 0.12, 0, 0.09]], p.woodDark, 5), Surface.wood));
    out.push(tag(limb([[s * (half + 0.42), 0.05, 0.32, 0.055], [s * (half + 0.2), 2.6, 0.26, 0.055]], p.wood, 5), Surface.wood), block(0.3, 0.85, 0.06, 0xfdf6e6, s * (half + 0.16), 3.0, 0.25, 0.7));
  }
  return out;
}

/** The harbour light: one ribbon of red winding up a flared white tower, a railed gallery, a keeper's door; `lampY` as today. */
export function lightParts(): BufferGeometry[] {
  const [WHITE, RED, INK, GOLD] = [0xfffaf0, 0xff5a30, 0x2b3a55, 0xf6c445];
  const sides = 12;
  const rows = 10;
  const radius = (t: number): number => 0.86 + 0.75 * (1 - t) ** 2.2;
  const pos: number[] = [];
  const col: number[] = [];
  const c = new Color();
  const at = (i: number, k: number): number[] => [Math.cos(((i + k * 0.9) / sides) * Math.PI * 2) * radius(k / rows), 0.8 + (k / rows) * 5, Math.sin(((i + k * 0.9) / sides) * Math.PI * 2) * radius(k / rows)];
  for (let k = 0; k < rows; k++) {
    for (let i = 0; i < sides; i++) {
      const [a, b, d, e] = [at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1)];
      for (const t of [[a, e, b], [b, e, d]]) {
        pos.push(...t.flat());
        c.set(i % 6 < 3 ? RED : WHITE);
        for (let q = 0; q < 3; q++) col.push(c.r, c.g, c.b);
      }
    }
  }
  const out: BufferGeometry[] = [painted(pos, col)];
  const y = 5.8;
  out.push(skin([[1.75, 0], [1.75, 0.55], [1.5, 0.85]].map(([r, h]) => Array.from({ length: 10 }, (_, i) => new Vector3(Math.cos((i / 10) * 6.2832) * r!, h!, Math.sin((i / 10) * 6.2832) * r!))), 0xd2bc9a));
  const drum = (r0: number, r1: number, y0: number, y1: number, colour: number): BufferGeometry => skin([[r0, y0], [r1, y1]].map(([r, h]) => Array.from({ length: 10 }, (_, i) => new Vector3(Math.cos((i / 10) * 6.2832) * r!, h!, Math.sin((i / 10) * 6.2832) * r!))), colour);
  out.push(drum(0.9, 1.4, y - 0.3, y, INK), drum(1.4, 1.4, y, y + 0.1, INK));
  for (let k = 0; k < 10; k++) {
    const [a, b] = [(k / 10) * 6.2832, ((k + 1) / 10) * 6.2832];
    out.push(block(0.06, 0.6, 0.06, INK, Math.cos(a) * 1.32, y + 0.38, Math.sin(a) * 1.32), limb([[Math.cos(a) * 1.32, y + 0.68, Math.sin(a) * 1.32, 0.045], [Math.cos(b) * 1.32, y + 0.68, Math.sin(b) * 1.32, 0.045]], INK, 3));
  }
  for (let k = 0; k < 5; k++) out.push(block(0.07, 1.0, 0.07, INK, Math.cos(k * 1.2566) * 0.68, y + 0.6, Math.sin(k * 1.2566) * 0.68));
  out.push(drum(0.62, 0.62, y + 0.1, y + 0.3, RED), drum(1.0, 0.62, y + 1.1, y + 1.45, RED), drum(0.62, 0.05, y + 1.45, y + 1.95, RED), facet(rock(0.17, GOLD, 0, y + 2.05, 0, 1), GOLD));
  for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    out.push(block(0.62, 1.05, 0.16, 0x7a4a2c, 0, 1.4, 1.42).rotateY(a), block(0.34, 0.46, 0.14, INK, 0, 3.5, 1.02).rotateY(a + 0.8));
  }
  return out;
}

/** A flat walk along part of a circle about the origin (x = r cos a, z = r sin a), its top at `h`. */
export function arcBand(r0: number, r1: number, h: number, a0: number, a1: number): BufferGeometry {
  const n = Math.max(8, Math.ceil((r1 * (a1 - a0)) / 0.7));
  const pos: number[] = [];
  const at = (r: number, i: number): number[] => [r * Math.cos(a0 + ((a1 - a0) * i) / n), h, r * Math.sin(a0 + ((a1 - a0) * i) / n)];
  for (let i = 0; i < n; i++) pos.push(...at(r0, i), ...at(r1, i + 1), ...at(r1, i), ...at(r0, i), ...at(r0, i + 1), ...at(r1, i + 1));
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.computeVertexNormals();
  return g;
}

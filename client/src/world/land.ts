import { BufferAttribute, BufferGeometry, Color, ExtrudeGeometry, Shape, Vector3 } from 'three';
import { WATER_Y } from './dressing';
import { facet, rock } from './landmarks/shapes';
import { beachAt, BRIDGE, headland, HEADLANDS, HILL, seaArch, seaArchFeet, type Frame, type Stream } from './land-plan';
import { lawnColour } from './lawn-colour';
import type { Circle } from './layout';
import { limb, painted, skin, tag, type Paint } from './loft';
import type { LookPalette } from './look';
import { seededRandom } from './random';
import { Surface } from './surfaces';
import { rippleCode, splashCode, streamCode } from './water-motion';

const WATER = 0x4fbfd4;
const FALL = 0xc4f0f2;

/** Discs the water's shore follows besides the island's own. */
export function headlandDiscs(f: Frame): Circle[] {
  const r = f.c.radius;
  return [HILL, ...HEADLANDS].map((d) => {
    const out = headland(d, r);
    const own = d === HILL ? r * 0.5 : 4;
    const at = f.at(Math.cos(d) * (r + out - own), Math.sin(d) * (r + out - own));
    return { x: at.x, z: at.z, radius: own };
  });
}

/** What a boat goes round at island `f` besides its round shore: the headlands (kept `shore` m off) and the sea arch's feet. */
export function headlandSolids(f: Frame, shore: number): Circle[] {
  const feet = seaArchFeet(f.c.radius).map(([u, v, r]) => ({ ...xz(f.at(u, v)), radius: r + HULL }));
  return [...headlandDiscs(f).map((d) => ({ ...d, radius: d.radius + shore })), ...feet];
}
const xz = ({ x, z }: Vector3): { x: number; z: number } => ({ x, z });
/** Half the boat's beam and a little (m). */
const HULL = 1.6;

/** The island's edge as one skin: the lawn runs out into headlands, hangs over in ragged turf, and falls in broad cut faces to a beach. */
export function coast(f: Frame, p: LookPalette): BufferGeometry[] {
  const R = f.c.radius;
  const rand = seededRandom(Math.round(f.c.x * 73 + f.c.z * 131) ^ 0x2886);
  const n = Math.round(R * 2.7);
  const cols = Array.from({ length: n }, (_, i) => {
    const d = ((i + (rand() - 0.5) * 0.55) / n) * Math.PI * 2 - Math.PI;
    const o = headland(d, R);
    const out = i % 2 ? 0.75 + rand() * 0.5 : -0.1 + rand() * 0.25;
    const drip = 0.25 + rand() ** 2 * 1.3;
    const rise = Math.min(1, o / 5) * 1.7;
    const bay = beachAt(d);
    const at = (r: number, y: number) => f.at(Math.cos(d) * r, Math.sin(d) * r, y);
    const e = R + o;
    return {
      top: [at(R - 0.7, -0.05), at(R + o * 0.45, rise * 0.75 + 0.01), at(e + 0.05, rise + 0.01), at(e + 0.4, rise - 0.28), at(e + 0.32 + out * 0.4, rise - 0.3 - drip)],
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
    if (Math.abs(s.line[i]![0] - s.bridge) < 2.6 && Math.abs(s.line[i]![1]) < 2.4) continue;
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

/** A small humpback stone bridge over the stream, along the entry walk. */
export function bridgeParts(f: Frame, s: Stream, p: LookPalette): BufferGeometry[] {
  const out: BufferGeometry[] = [];
  const ub = s.bridge;
  const { half, wide } = BRIDGE;
  const rise = 0.75;
  const top = (t: number): number => 0.1 + rise * (1 - (t / half) ** 2);
  const place = (g: BufferGeometry): void => void out.push(g.rotateY(f.yaw).translate(...f.at(ub, 0).toArray()));
  const n = 9;
  for (let k = 0; k < n; k++) {
    const [a, b] = [-half + (2 * half * k) / n, -half + (2 * half * (k + 1)) / n];
    const tone: Paint = (_, m) => (m.y > 0.5 ? (k % 2 ? 0xf0dfc0 : p.trim) : p.trimShade);
    place(tag(skin([k ? a : a + 0.01, k === n - 1 ? b - 0.01 : b].map((t) => [[-wide, top(t)], [wide, top(t)], [wide, top(t) - 0.2], [-wide, top(t) - 0.2]].map(([x, y]) => new Vector3(x!, Math.max(0, y!), t))), tone), Surface.paving));
    for (const x of [-1, 1]) {
      const h = 0.52 + (k === 0 || k === n - 1 ? 0.22 : 0);
      place(tag(skin([a + 0.02, b - 0.06].map((t) => [[x * wide - 0.18, top(t) + h], [x * wide + 0.18, top(t) + h], [x * wide + 0.22, top(t) - 0.12], [x * wide - 0.22, top(t) - 0.12]].map(([q, y]) => new Vector3(q!, y!, t))), k % 2 ? p.stone : p.stoneDark), Surface.rock));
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
  const out: BufferGeometry[] = [];
  const { at: spot, k, turn } = seaArch(R);
  const c = f.at(...spot);
  const stone: Paint = (q, m) => (m.y > 0.6 && q.y > WATER_Y + 4 ? p.grass : q.y > WATER_Y + 3.4 ? p.cliffHigh : q.y < WATER_Y + 0.7 ? p.dirtDark : p.cliffLow);
  const arch = limb([[-4.2, -4, 0, 1.9], [-3.6, -1.4, 0.2, 1.5], [-2.4, 1.0, 0, 1.45], [0, 2.1, -0.1, 1.25], [2.2, 1.2, 0, 1.3], [3.1, -1.2, 0.2, 1.2], [3.5, -4, 0, 1.6]], stone, 7);
  out.push(tag(arch.scale(k, k, k).rotateY(f.yaw + turn).translate(c.x, 0, c.z), Surface.rock));
  const rand = seededRandom(Math.round(f.c.x + f.c.z * 5));
  for (const [b, o] of [[1.2, 1.4], [1.62, 1.9], [-1.38, 1.6], [-1.86, 1.7], [2.7, 2], [-2.75, 1.8]] as const) {
    for (let i = 0; i < 2; i++) {
      const a = b + i * 0.045;
      const q = R + headland(a, R) + o + i * 0.9;
      const at = f.at(Math.cos(a) * q, Math.sin(a) * q);
      out.push(tag(rock((i ? 0.6 : 1.25) * (0.8 + rand() * 0.4), i ? p.rock : p.cliffLow, 0, WATER_Y + 0.15, 0, 0.7).rotateY(i).translate(at.x, 0, at.z), Surface.rock));
    }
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

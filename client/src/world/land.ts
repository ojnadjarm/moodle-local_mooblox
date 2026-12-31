import { BoxGeometry, BufferAttribute, BufferGeometry, Color, ExtrudeGeometry, OctahedronGeometry, Shape, Vector3 } from 'three';
import { WATER_Y } from './dressing';
import { facet, rock } from './landmarks/shapes';
import { beachAt, BRIDGE, headland, HEADLANDS, HILL, seaArch, seaArchFeet, type Frame, type Stream } from './land-plan';
import { lawnColour } from './lawn-colour';
import type { Circle } from './layout';
import { limb, painted, skin, tag, type Paint } from './loft';
import type { LookPalette } from './look';
import { seededRandom } from './random';
import { Surface } from './surfaces';
import { brookCode, codeEach, LIP, SPRAY } from './water-motion';

/** The stream's water at the banks and in the middle (the sea's shallow and deeper blue), and its foam. */
const SHALLOW = 0x7fe0dc;
const DEEP = 0x42b0dc;
const FOAM = 0xeefcfd;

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

/** A cut across the stream: metres along its course (`LIP` at the rim), half its width, and its points `k` half widths to the side at height `y`. */
interface Cut {
  readonly along: number;
  readonly w: number;
  at(k: number, y: number): Vector3;
}

/**
 * The stream as one skin with nothing stacked: turf runs down sandy banks into water that deepens to the middle, slides over the
 * rim and falls to the sea; foam where it parts round the bank stones and where it lands. The scenery shader makes it flow (`brookCode`).
 */
export function streamParts(f: Frame, s: Stream, p: LookPalette): BufferGeometry[] {
  const rand = seededRandom(Math.round(f.c.x * 7 + f.c.z * 3));
  const n = s.line.length;
  const run = s.line.map((q, i) => (i ? Math.hypot(q[0] - s.line[i - 1]![0], q[1] - s.line[i - 1]![1]) : 0));
  let along = LIP - run.reduce((a, b) => a + b, 0);
  const cuts = s.line.map(([u, v, w], i): Cut => {
    const [a, b] = [s.line[Math.max(0, i - 1)]!, s.line[Math.min(n - 1, i + 1)]!];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const [su, sv] = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
    return { along: (along += run[i]!), w, at: (k, y) => f.at(u + su * k * w, v + sv * k * w, y) };
  });
  const [eu, ev, ew] = s.line[n - 1]!;
  const l = Math.hypot(eu, ev);
  /** The fall `o` metres out from the rim; its sides tuck in behind it. */
  const falling = (o: number, y: number, down: number): Cut => ({ along: LIP + down, w: ew, at: (k, dy) => {
    const out = o - (k * k * o) / 7;
    return f.at(eu + (eu / l) * out - (ev / l) * k * ew, ev + (ev / l) * out + (eu / l) * k * ew, y + dy);
  } });
  cuts[n - 1] = falling(0, 0, 0);
  const pos: number[] = [];
  const col: number[] = [];
  const code: number[] = [];
  const tri = (a: Point, b: Point, d: Point, tone = 1): void => {
    const up = (b.at.z - a.at.z) * (d.at.x - a.at.x) - (b.at.x - a.at.x) * (d.at.z - a.at.z);
    for (const q of up < 0 ? [a, d, b] : [a, b, d]) pos.push(q.at.x, q.at.y, q.at.z), col.push(q.colour.r * tone, q.colour.g * tone, q.colour.b * tone), code.push(q.code);
  };
  const quad = (a: Point, b: Point, d: Point, e: Point, tone = 1): void => (tri(a, b, d, tone), tri(a, d, e, tone));
  const [shallow, deep, foam, sand] = [SHALLOW, DEEP, FOAM, p.sand].map((c) => new Color(c)) as [Color, Color, Color, Color];
  const water = (c: Cut, k: number, y: number, white = 0): Point => ({ at: c.at(k, y), colour: deep.clone().lerp(shallow, Math.abs(k)).lerp(foam, white), code: brookCode(c.along, k) });

  // The banks, their outer edge the lawn's own colour.
  const bank = cuts.map((c) => [-1, 1].map((k) => {
    const [shore, crest] = [1, 0.14];
    const edge = c.at(k * (shore + (crest + 0.24) / c.w), -0.02);
    return [{ at: edge, colour: lawnColour(p, edge.x, edge.z), code: 0 }, { at: c.at(k * (shore + crest / c.w), 0.062), colour: sand, code: 0 }, { ...water(c, k, 0, rand() * 0.5), at: c.at(k * shore, 0.04) }] as const;
  }));
  const dry = (q: Point): Point => ({ ...q, colour: sand, code: 0 });
  for (let i = 0; i + 1 < n; i++) {
    const [[a, b], [d, e]] = [bank[i]!, bank[i + 1]!] as [[Bank, Bank], [Bank, Bank]];
    quad(a[0], a[1], d[1], d[0]), quad(b[1], b[0], e[0], e[1]);
    quad(a[1], dry(a[2]), dry(d[2]), d[1], 0.86), quad(dry(b[2]), b[1], e[1], dry(e[2]), 0.86);
  }
  const banks = pos.length / 3;
  for (let i = 0; i + 1 < n; i++) {
    const [[a, b], [d, e]] = [bank[i]!, bank[i + 1]!] as [[Bank, Bank], [Bank, Bank]];
    const [m, o] = [water(cuts[i]!, 0, 0.04), water(cuts[i + 1]!, 0, 0.04)];
    quad(a[2], m, o, d[2], 0.95 + rand() * 0.1), quad(m, b[2], e[2], o, 0.95 + rand() * 0.1);
  }
  const drop = [[0, 0.04, 0, 0], [0.75, 0.02, 0.7, 0], [1.35, -0.4, 1.1, 0.1], [1.8, -1.3, 1.5, 0.2], [2.1, -2.2, 1.9, 0.3], [2.3, WATER_Y - 0.05, 2.2, 0.5]] as const;
  for (let j = -3; j < 3; j++) {
    const pale = rand() * 0.45;
    const [a, b] = [j, j + 1].map((q) => drop.map(([o, y, down, white]) => water(falling(o, y, down), q / 3, 0, white + pale * Math.min(1, down)))) as [Point[], Point[]];
    for (let i = 0; i + 1 < drop.length; i++) quad(a[i]!, b[i]!, b[i + 1]!, a[i + 1]!);
  }

  /** Foam standing a little proud of the water round `mid`, ragged and thinning out to `rim`. */
  const froth = (along: number, mid: Vector3, side: number, rim: readonly { readonly down: number; readonly at: Vector3; readonly colour: Color }[]): void => {
    const top = { at: mid, colour: foam, code: brookCode(along, side * 1.6) };
    const edge = rim.map(({ down, at, colour }, i): Point => ({ at, colour, code: brookCode(along + down, side * (i % 2 ? 0.6 : 0.1)) }));
    edge.forEach((q, i) => tri(top, q, edge[(i + 1) % edge.length]!));
  };
  const round = (sides: number): number[] => Array.from({ length: sides }, (_, i) => ((i + 0.5) / sides) * Math.PI * 2);
  const out: BufferGeometry[] = [];
  // Bank stones, never a row: pairs and singles, their feet in the water, which trails foam behind them.
  for (let i = 2; i < n - 1; i++) {
    if (i > 0) continue;
    const k = rand() < 0.5 ? -1 : 1;
    const c = cuts[i]!;
    const r = 0.22 + rand() * 0.24;
    if (Math.abs(s.line[i]![0] - s.bridge) < 2.6 && Math.abs(s.line[i]![1]) < 2.4) continue;
    const q = c.at(k * (1 - 0.1 / c.w), 0.08);
    out.push(tag(rock(r, rand() < 0.5 ? p.rock : p.stoneDark, q.x, q.y, q.z, 0.65), Surface.rock));
    const flow = cuts[i + 1]!.at(0, 0).sub(cuts[i - 1]!.at(0, 0)).normalize();
    froth(c.along, c.at(k * (1 - 0.2 / c.w), 0.09), k, round(8).map((a) => {
      const down = Math.cos(a) * r * (Math.cos(a) > 0 ? 3 : 1.6);
      const to = Math.min(1, 1 - (0.1 + Math.sin(a) * r * 1.7) / c.w);
      return { down, at: c.at(k * to, 0.02).addScaledVector(flow, down), colour: water(c, to, 0).colour };
    }));
  }
  // Where it lands: foam running out over the sea, and drops thrown up.
  const foot = (o: number, side: number, y: number): Vector3 => falling(o, y, 0).at(0, 0).addScaledVector(falling(0, 0, 0).at(1, 0).sub(falling(0, 0, 0).at(0, 0)).normalize(), side);
  froth(LIP + 2.2, foot(2.2, 0, WATER_Y + 0.14), 1, round(10).map((a) => ({ down: 1.4, at: foot(2.2 + Math.cos(a) * 1.5, Math.sin(a) * ew * 1.5, WATER_Y - 0.04), colour: shallow.clone().lerp(foam, 0.35) })));
  for (let i = 0; i < 7; i++) {
    const q = foot(2.35 + rand() * 0.7, (i / 3 - 1) * ew * 0.95, WATER_Y - 0.35);
    out.push(codeEach(tag(facet(new OctahedronGeometry(0.07 + rand() * 0.08), FOAM, q.x, q.y, q.z), Surface.metal), () => SPRAY + ((i * 0.37) % 1) * 0.98));
  }
  const skinned = painted(pos, col);
  skinned.setAttribute('surface', new BufferAttribute(new Float32Array(pos.length / 3).fill(Surface.metal).fill(Surface.sand, 0, banks), 1));
  return [codeEach(skinned, (i) => code[i]!), ...out];
}

interface Point {
  readonly at: Vector3;
  readonly colour: Color;
  readonly code: number;
}
/** One bank at a cut: its edge on the lawn, its crest, the water's edge. */
type Bank = readonly [Point, Point, Point];

/** Tones of a walk's slabs, laid in turn across the way it goes. */
export const SLABS = [0xe48a55, 0xdb7d49] as const;
/** Lanterns on the bridge's posts, up from the ground (m). */
export const BRIDGE_LIGHT = 1.52;

/** A small humpback bridge over the stream: the walk itself arches over, between two unbroken cream walls that end in lantern posts. */
export function bridgeParts(f: Frame, s: Stream, p: LookPalette): BufferGeometry[] {
  const out: BufferGeometry[] = [];
  const ub = s.bridge;
  const { half, wide } = BRIDGE;
  const rise = 0.75;
  const top = (t: number): number => 0.1 + rise * (1 - (t / half) ** 2);
  const place = (g: BufferGeometry): void => void out.push(g.rotateY(f.yaw).translate(...f.at(ub, 0).toArray()));
  const n = 10;
  for (let k = 0; k < n; k++) {
    const [a, b] = [-half + (2 * half * k) / n, -half + (2 * half * (k + 1)) / n];
    place(skin([a, b].map((t) => [[-wide, top(t)], [wide, top(t)], [wide, top(t) - 0.2], [-wide, top(t) - 0.2]].map(([x, y]) => new Vector3(x!, Math.max(0, y!), t))), SLABS[k % 2]!));
  }
  const cuts = Array.from({ length: 11 }, (_, k) => -half + 0.1 + ((2 * half - 0.2) * k) / 10);
  for (const x of [-1, 1]) {
    const at = (t: number): Vector3[] => [[-0.17, -0.12], [-0.17, 0.4], [-0.1, 0.48], [0.1, 0.48], [0.17, 0.4], [0.17, -0.12]].map(([q, y]) => new Vector3(x * wide + q!, top(t) + y!, t));
    place(skin(cuts.map(at), (_, m) => (m.y > 0.5 ? p.trim : p.trimShade)));
    for (const z of [-half, half]) {
      place(skin([[0, 0.3], [0.98, 0.26], [1.02, 0.34], [1.14, 0.34], [1.2, 0.28]].map(([y, r]) => [[r, r], [-r!, r], [-r!, -r!], [r, -r!]].map(([q, w]) => new Vector3(x * wide + q!, y!, z + w!))), (_, m) => (m.y > 0.5 ? p.trim : p.trimShade)));
      place(skin([[1.72, 0.27], [1.94, 0.04]].map(([y, r]) => [[r, r], [-r!, r], [-r!, -r!], [r, -r!]].map(([q, w]) => new Vector3(x * wide + q!, y!, z + w!))), 0x1f7a78));
      for (const [q, w] of [[0.17, 0.17], [-0.17, 0.17], [-0.17, -0.17], [0.17, -0.17]] as const) place(facet(new BoxGeometry(0.05, 0.54, 0.05), 0x1f7a78, x * wide + q, 1.46, z + w));
    }
  }
  const cheek = new Shape();
  cheek.moveTo(-half, 0);
  for (let k = 0; k <= 8; k++) cheek.lineTo(-half + (2 * half * k) / 8, top(-half + (2 * half * k) / 8) - 0.05);
  cheek.lineTo(half, 0);
  cheek.lineTo(1.35, 0);
  cheek.absellipse(0, 0, 1.35, 0.52, 0, Math.PI, false);
  cheek.closePath();
  for (const x of [-1, 1]) place(tag(facet(new ExtrudeGeometry(cheek, { depth: 0.2, bevelEnabled: false, curveSegments: 6 }).rotateY(-Math.PI / 2).translate(x * wide + 0.1, 0, 0), p.trimShade), Surface.metal));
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

/** A walk along part of a circle about the origin, laid in slabs across it that alternate two near tones. */
export function slabArc(r0: number, r1: number, h: number, a0: number, a1: number): BufferGeometry {
  const slabs = Math.max(1, Math.round((((r0 + r1) / 2) * (a1 - a0)) / 0.62));
  const pos: number[] = [];
  const col: number[] = [];
  const k = new Color();
  const at = (r: number, a: number): number[] => [r * Math.cos(a), h, r * Math.sin(a)];
  for (let i = 0; i < slabs; i++) {
    k.set(SLABS[i % 2]!);
    for (let j = 0; j < 2; j++) {
      const [p, q] = [a0 + ((a1 - a0) * (i + j / 2)) / slabs, a0 + ((a1 - a0) * (i + (j + 1) / 2)) / slabs];
      pos.push(...at(r0, p), ...at(r1, q), ...at(r1, p), ...at(r0, p), ...at(r0, q), ...at(r1, q));
      for (let v = 0; v < 6; v++) col.push(k.r, k.g, k.b);
    }
  }
  return painted(pos, col);
}

/** A combed band of lawn between two radii about (cx, cz), cut off `hem` m inside the round rim of island `c`; null where none of it is on land. */
export function lawnBand(c: Circle, cx: number, cz: number, r0: number, r1: number, hem: number, colour: number): BufferGeometry | null {
  const n = 120;
  const pos: number[] = [];
  const col: number[] = [];
  const k = new Color(colour);
  const R = c.radius - hem;
  const [ox, oz] = [cx - c.x, cz - c.z];
  // Distance from the band's centre to the rim along a bearing, as the span of radii on land.
  const land = (a: number): readonly [number, number] => {
    const [dx, dz] = [Math.cos(a), Math.sin(a)];
    const b = ox * dx + oz * dz;
    const disc = b * b - (ox * ox + oz * oz - R * R);
    return disc <= 0 ? [0, 0] : [Math.max(0, -b - Math.sqrt(disc)), Math.max(0, -b + Math.sqrt(disc))];
  };
  const at = (r: number, a: number): number[] => [cx + r * Math.cos(a), 0.018, cz + r * Math.sin(a)];
  for (let i = 0; i < n; i++) {
    const [p, q] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2];
    const [[p0, p1], [q0, q1]] = [land(p), land(q)];
    const [a0, a1, b0, b1] = [Math.min(r1, Math.max(r0, p0)), Math.max(r0, Math.min(r1, p1)), Math.min(r1, Math.max(r0, q0)), Math.max(r0, Math.min(r1, q1))];
    if (a1 - a0 < 0.01 && b1 - b0 < 0.01) continue;
    pos.push(...at(a0, p), ...at(b1, q), ...at(a1, p), ...at(a0, p), ...at(b0, q), ...at(b1, q));
    for (let v = 0; v < 6; v++) col.push(k.r, k.g, k.b);
  }
  return pos.length ? painted(pos, col) : null;
}

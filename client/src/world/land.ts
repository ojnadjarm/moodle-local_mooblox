import { BoxGeometry, BufferAttribute, BufferGeometry, Color, ExtrudeGeometry, OctahedronGeometry, Shape, Vector3 } from 'three';
import { WATER_Y } from './dressing';
import { facet, rock } from './landmarks/shapes';
import { beachAt, BRIDGE, headland, HEADLANDS, HILL, seaArch, seaArchFeet, type Frame, type Stream } from './land-plan';
import { lawnColour } from './lawn-colour';
import type { Circle } from './layout';
import { join, limb, painted, plate, skin, tag, type Paint } from './loft';
import type { LookPalette } from './look';
import { seededRandom } from './random';
import { seaStone } from './stones';
import { Surface, type SurfaceId } from './surfaces';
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

  // The banks, their outer edge the lawn's own colour, wandering a little so that the stream is no ribbon.
  const bank = cuts.map((c, i) => [-1, 1].map((k) => {
    const free = i < n - 1 && (Math.abs(s.line[i]![0] - s.bridge) > 2.6 || Math.abs(s.line[i]![1]) > 3.6);
    const [shore, crest] = [1 + (free ? (rand() - 0.5) * 0.2 : 0), 0.14 + (free ? rand() * 0.14 : 0)];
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
    // Stones lie where water leaves them: on the inside of a bend, at the pond's mouth, by the bridge's feet.
    const near = Math.abs(Math.hypot(s.line[i]![0] - s.bridge, s.line[i]![1]) - 3.4) < 0.8 || Math.hypot(s.line[i]![0] - s.pond.u, s.line[i]![1] - s.pond.v) < 1.6;
    if (!near && i % 5 > 1) continue;
    const k = near ? (i % 2 ? -1 : 1) : Math.floor(i / 5) % 2 ? -1 : 1;
    const c = cuts[i]!;
    const r = 0.22 + rand() * 0.24;
    if (Math.abs(s.line[i]![0] - s.bridge) < 2.6 && Math.abs(s.line[i]![1]) < 2.4) continue;
    for (const [o, z, m] of [[0, 0, 1], [0.3, 0.42, 0.62], [0.34, -0.36, 0.45]] as const) {
      const w = c.at(k * (1 + (o - 0.1) / c.w), 0.07);
      const along = cuts[i + 1]!.at(0, 0).sub(cuts[i - 1]!.at(0, 0)).normalize();
      out.push(tag(mossy(rock(r * m, rand() < 0.5 ? p.rock : p.stoneDark, w.x + along.x * z, w.y, w.z + along.z * z, 0.7)), Surface.rock));
    }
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

/** Moss on whatever of a stone faces up. */
function mossy(g: BufferGeometry): BufferGeometry {
  const [nrm, col, moss] = [g.getAttribute('normal'), g.getAttribute('color'), new Color(MOSS)];
  for (let i = 0; i < nrm.count; i++) if (nrm.getY(i) > 0.75) col.setXYZ(i, moss.r, moss.g, moss.b);
  return g;
}

interface Point {
  readonly at: Vector3;
  readonly colour: Color;
  readonly code: number;
}
/** One bank at a cut: its edge on the lawn, its crest, the water's edge. */
type Bank = readonly [Point, Point, Point];

/** Lantern flames on the bridge's posts, up from the ground (m). */
export const BRIDGE_LIGHT = 1.62;
const MOSS = 0x7fa652;

const RISE = 0.75;
/** Height of the bridge's deck `t` metres from its middle. */
const deckTop = (t: number): number => 0.1 + RISE * (1 - (t / BRIDGE.half) ** 2);

/** What the kid walks on and against at the bridge: a plain deck between two walls. */
export function bridgeSolids(f: Frame, s: Stream): BufferGeometry[] {
  const { half, wide } = BRIDGE;
  const n = 9;
  const at = (k: number): number => -half + (2 * half * k) / n;
  const ring = (x0: number, x1: number, low: number, high: number) => (t: number): Vector3[] => [[x0, high], [x1, high], [x1, low], [x0, low]].map(([x, y]) => new Vector3(x!, Math.max(0, deckTop(t) + y!), t));
  return Array.from({ length: n }, (_, k) => k).flatMap((k) => {
    const h = 0.52 + (k === 0 || k === n - 1 ? 0.22 : 0);
    return [ring(-wide, wide, -0.2, 0), ring(-wide - 0.2, -wide + 0.18, -1, h), ring(wide - 0.18, wide + 0.2, -1, h)].map((r) => skin([r(at(k)), r(at(k + 1))], 0).rotateY(f.yaw).translate(...f.at(s.bridge, 0).toArray()));
  });
}

/** A small humpback bridge over the stream, laid stone by stone: wedges round the arch, courses to the deck, a parapet of uprights under cap stones, a lantern post at each corner; `fine`: what is only seen up close. */
export function bridgeParts(f: Frame, s: Stream, p: LookPalette): { readonly body: BufferGeometry[]; readonly fine: BufferGeometry[] } {
  const [body, fine]: [BufferGeometry[], BufferGeometry[]] = [[], []];
  const { half, wide } = BRIDGE;
  const rand = seededRandom(Math.round(f.c.x * 13 + f.c.z * 7));
  const top = deckTop;
  const put = (out: BufferGeometry[]) => (g: BufferGeometry, surface: SurfaceId = Surface.rock): void => void out.push(tag(g, surface).rotateY(f.yaw).translate(...f.at(s.bridge, 0).toArray()));
  const [place, lay] = [put(body), put(fine)];
  const tones = [p.stone, 0xe2cfae, p.stoneDark, 0xc8b394, 0xeadcc2];
  const tone = (): number => tones[Math.floor(rand() * tones.length)]!;
  const tmp = new Color();
  const wet = (hex: number, y: number): number => (y < 0.3 ? tmp.set(hex).lerp(DAMP, 0.75 - y).getHex() : hex);
  const joint = 0.022;

  const n = 9;
  for (let k = 0; k < n; k++) {
    const [a, b] = [-half + (2 * half * k) / n, -half + (2 * half * (k + 1)) / n];
    const deck: Paint = (_, m) => (m.y > 0.5 ? (k % 2 ? 0xf0dfc0 : p.trim) : p.trimShade);
    place(skin([k ? a : a + 0.01, k === n - 1 ? b - 0.01 : b].map((t) => [[-wide, top(t)], [wide, top(t)], [wide, top(t) - 0.2], [-wide, top(t) - 0.2]].map(([x, y]) => new Vector3(x!, Math.max(0, y!), t))), deck), Surface.paving);
  }

  const [archW, archH, ring] = [1.35, 0.52, 0.3];
  const over = (t: number): number => (Math.abs(t) < archW + ring ? (archH + ring) * Math.sqrt(1 - (t / (archW + ring)) ** 2) : 0);
  /** One stone of a wall face: its corners [along, up], from the wall's middle out to `proud`, the outer edge cut back. */
  const stone = (x: number, c: readonly (readonly [number, number])[], proud: number, colour: number): void => {
    const [mt, my] = [c.reduce((q, e) => q + e[0], 0) / c.length, c.reduce((q, e) => q + e[1], 0) / c.length];
    const at = (o: number, cut: number): Vector3[] => c.map(([t, y]) => new Vector3(x * (wide + o), y + Math.sign(my - y) * cut, t + Math.sign(mt - t) * cut));
    lay(skin([at(0.1, joint), at(proud, joint + 0.03)], wet(colour, my), 'last'));
  };
  for (const x of [-1, 1]) {
    // The dark joints the stones stand in.
    const back = new Shape();
    back.moveTo(-half, 0);
    for (let k = 0; k <= 8; k++) back.lineTo(-half + (2 * half * k) / 8, top(-half + (2 * half * k) / 8) - 0.04);
    back.lineTo(half, 0);
    back.lineTo(archW, 0);
    back.absellipse(0, 0, archW, archH, 0, Math.PI, false);
    back.closePath();
    place(facet(new ExtrudeGeometry(back, { depth: 0.24, bevelEnabled: false, curveSegments: 6 }).rotateY(-Math.PI / 2).translate(x * wide + 0.12, 0, 0), 0x9c876c));
    const wedges = 9;
    for (let k = 0; k < wedges; k++) {
      const [a, b] = [(k / wedges) * Math.PI, ((k + 1) / wedges) * Math.PI];
      const key = k === (wedges - 1) / 2;
      const o = key ? ring + 0.1 : ring;
      stone(x, [[Math.cos(a) * archW, Math.sin(a) * archH], [Math.cos(a) * (archW + o), Math.sin(a) * (archH + o)], [Math.cos(b) * (archW + o), Math.sin(b) * (archH + o)], [Math.cos(b) * archW, Math.sin(b) * archH]], key ? 0.24 : 0.2, key ? p.trim : k % 2 ? p.stoneDark : p.stone);
    }
    for (let row = 0; row < 4; row++) {
      const [y0, y1] = [row * 0.21, (row + 1) * 0.21];
      for (let t = -half + (row % 2 ? 0.02 : 0.3); t < half - 0.1;) {
        const len = 0.42 + rand() * 0.22;
        const [a, b] = [t, Math.min(half - 0.02, t + len)];
        t = b;
        const low = [a, b].map((q) => Math.max(y0, over(q) + (Math.abs(q) < archW + ring ? 0.02 : 0)));
        const high = [a, b].map((q) => Math.min(y1, top(q) - 0.05));
        if (high[0]! - low[0]! < 0.05 || high[1]! - low[1]! < 0.05) continue;
        stone(x, [[a, low[0]!], [b, low[1]!], [b, high[1]!], [a, high[0]!]], 0.13 + rand() * 0.03, tone());
      }
    }
    // The parapet: uprights shoulder to shoulder, each under its own cap stone.
    const m = 10;
    const [from, to] = [-half + 0.27, half - 0.27];
    for (let k = 0; k < m; k++) {
      const [a, b] = [from + ((to - from) * k) / m + joint / 2, from + ((to - from) * (k + 1)) / m - joint / 2];
      const colour = tone();
      const sect = (o: number, cut: number): Vector3[] => [[a + cut, top(a) - 0.1], [b - cut, top(b) - 0.1], [b - cut, top(b) + 0.4], [a + cut, top(a) + 0.4]].map(([t, y]) => new Vector3(x * wide + o, y!, t!));
      place(skin([sect(-0.17, 0.02), sect(0.17, 0.02)], colour));
      const mossy = rand() < 0.35;
      const cap = (t: number): Vector3[] => [[-0.23, 0.39], [-0.23, 0.49], [-0.15, 0.56], [0.15, 0.56], [0.23, 0.49], [0.23, 0.39]].map(([o, y]) => new Vector3(x * wide + o!, top(t) + y!, t));
      place(skin([cap(a - 0.005), cap(b + 0.005)], (_, v) => (mossy && v.y > 0.4 && v.x * x > -0.2 ? MOSS : v.y > 0.4 ? p.trim : p.trimShade), 'none'));
    }
    for (const z of [-half, half]) {
      const square = (r: number, y: number): Vector3[] => [[r, r], [-r, r], [-r, -r], [r, -r]].map(([q, w]) => new Vector3(x * wide + q!, y, z + w!));
      [[0, 0.32, 0.3], [0.31, 0.27, 0.36], [0.68, 0.27, 0.34], [1.03, 0.34, 0.12]].forEach(([y, r, h], i) => place(skin([square(r! - 0.03, y!), square(r!, y! + 0.04), square(r!, y! + h! - 0.04), square(r! - 0.03, y! + h! - 0.01)], i === 3 ? p.trim : wet([p.stoneDark, p.stone, 0xe2cfae][i]!, y!))));
      lantern(lay, x * wide, 1.15, z);
    }
  }
  return { body, fine };
}
const DAMP = new Color(0x6f8a55);

/** The flame's middle over its lantern's foot (m). */
export const FLAME = 0.36;
/** An iron lantern on a post: a foot, four bars round the flame, a little pitched roof with its ring. */
export function lantern(place: (g: BufferGeometry, s?: SurfaceId) => void, x: number, y: number, z: number): void {
  const IRON = 0x3b4152;
  const hex = (r: number, h: number): Vector3[] => Array.from({ length: 6 }, (_, i) => new Vector3(x + Math.cos((i * Math.PI) / 3) * r, y + h, z + Math.sin((i * Math.PI) / 3) * r));
  place(skin([hex(0.2, 0), hex(0.2, 0.05), hex(0.15, 0.1)], IRON), Surface.metal);
  for (let i = 0; i < 6; i += 2) place(facet(new BoxGeometry(0.035, 0.56, 0.035), IRON, x + Math.cos((i * Math.PI) / 3) * 0.17, y + 0.36, z + Math.sin((i * Math.PI) / 3) * 0.17), Surface.metal);
  place(skin([hex(0.27, 0.6), hex(0.26, 0.65), hex(0.1, 0.84), hex(0.05, 0.92)], (_, n) => (n.y > 0.2 ? 0x2fa39a : 0x1f7a78)), Surface.metal);
  place(facet(new OctahedronGeometry(0.07), 0xf6c445, x, y + 0.97, z), Surface.metal);
}

/** Who lives on the pond has its place: short reeds in a stand between two signs, lily pads out of the current. */
export function pondLife(f: Frame, s: Stream): BufferGeometry {
  const rand = seededRandom(Math.round(f.c.x * 3 + f.c.z * 11));
  const parts: BufferGeometry[] = [];
  const { u, v, r } = s.pond;
  for (let i = 0; i < 11; i++) {
    const a = 1.35 + (i / 10) * 1.05 + (rand() - 0.5) * 0.2;
    const d = r * (0.66 + rand() * 0.2);
    const q = f.at(u + Math.cos(a) * d, v + Math.sin(a) * d);
    const h = 0.6 + rand() * 0.55;
    const [lx, lz] = [(rand() - 0.5) * 0.3, (rand() - 0.5) * 0.3];
    parts.push(limb([[q.x, -0.05, q.z, 0.035], [q.x + lx * 0.6, h * 0.7, q.z + lz * 0.6, 0.026], [q.x + lx, h, q.z + lz, 0.012]], 0x6fae58, 3));
    if (i % 3) parts.push(limb([[q.x + lx * 0.7, h * 0.76, q.z + lz * 0.7, 0.06], [q.x + lx, h, q.z + lz, 0.06]], 0x8a5636, 5));
    const b = rand() * 6;
    parts.push(plate([[q.x, 0, q.z], [q.x + Math.cos(b) * 0.09, 0, q.z + Math.sin(b) * 0.09], [q.x + Math.cos(b + 0.5) * 0.42, h * 0.8, q.z + Math.sin(b + 0.5) * 0.42]], 0.02, i % 2 ? 0x86c35c : 0x5da552));
  }
  for (const [a, d, k] of [[-0.6, 0.55, 0.34], [-0.1, 0.62, 0.26], [-0.95, 0.44, 0.22]] as const) {
    const q = f.at(u + Math.cos(a) * d * r, v + Math.sin(a) * d * r);
    const cut = rand() * 6;
    const pad = Array.from({ length: 8 }, (_, i) => [q.x + Math.cos(cut + 0.35 + (i / 7) * 5.6) * k, 0.085, q.z + Math.sin(cut + 0.35 + (i / 7) * 5.6) * k] as const);
    parts.push(plate([[q.x, 0.085, q.z], ...pad], 0.03, (_, m) => (m.y > 0.5 ? 0x74b85a : 0x4b8f55)));
    if (k > 0.3) for (let i = 0; i < 6; i++) {
      const b = (i / 6) * Math.PI * 2;
      parts.push(plate([[q.x, 0.11, q.z], [q.x + Math.cos(b - 0.35) * 0.12, 0.16, q.z + Math.sin(b - 0.35) * 0.12], [q.x + Math.cos(b) * 0.2, 0.24, q.z + Math.sin(b) * 0.2], [q.x + Math.cos(b + 0.35) * 0.12, 0.16, q.z + Math.sin(b + 0.35) * 0.12]], 0.02, i % 2 ? 0xffd3e2 : 0xfff3f6));
    }
  }
  return join(parts);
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
      const r = (i ? 0.6 : 1.25) * (0.8 + rand() * 0.4);
      out.push(seaStone(p, r, r * 1.05, Math.round(r * 9000), { sides: i ? 5 : 6, wet: 0.4, plain: i > 0 }).translate(at.x, WATER_Y, at.z));
    }
  }
  return out;
}

/** A rocky islet of the open sea about the origin (the waterline at 0): a stack with a green head and one leaning on it, some with a low one as `detail`; its head is `top` m up. */
export function islet(p: LookPalette, random: () => number): { readonly stack: BufferGeometry; readonly detail: BufferGeometry | null; readonly top: number } {
  const turn = random() * 6;
  const size = 0.9 + random() * 0.3;
  const seed = Math.round(turn * 1000);
  const set = (g: BufferGeometry): BufferGeometry => g.scale(size, size, size).rotateY(turn);
  return {
    stack: set(join([seaStone(p, 1.35, 2.5, seed, { sides: 6, wet: 0.66, turf: true }), seaStone(p, 0.85, 1.3, seed + 1, { sides: 5, wet: 0.62, lean: 0.3, plain: true }).translate(1.45, 0, 0.55)])),
    detail: size < 1.05 ? null : set(seaStone(p, 0.75, 0.8, seed + 2, { sides: 5, wet: 0.4, plain: true }).translate(-0.85, 0, 1.3)),
    top: 2.62 * size,
  };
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

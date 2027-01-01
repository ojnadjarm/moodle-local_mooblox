import { Matrix4, Quaternion, Vector3, type BufferGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SITTING, type BeastKind } from '../world/beasts';
import { WATER_Y } from '../world/dressing';
import { alternate, box, gable, gore, lathe, prism } from '../world/landmarks/shapes';
import type { ThemeId } from '../world/landmarks/themes';
import { BEAST_LOOK, BEAST_TURN, beastScale, beastSpot, headland, seaArch } from '../world/land-plan';
import { block, limb, loft, painted, plate } from '../world/loft';
import type { Circle } from '../world/layout';
import { MOUTH, WALL, wallLine, type Harbour } from './ports';

/** An island as it stands on the horizon: its own land, animal, landmark, harbour and trees in a few hundred faces. */
export interface IsleShape {
  readonly radius: number;
  /** Its activities; null on a plaza. */
  readonly count: number | null;
  readonly theme: ThemeId | null;
  readonly main: boolean;
  readonly guard: BeastKind;
  /** Its trees in the port's frame: right, towards the port, height, pointed. */
  readonly trees: readonly { readonly x: number; readonly z: number; readonly h: number; readonly pine: boolean }[];
}

/** The trees of `all` on island `c`, in its port's frame. */
export function treesOf(c: Circle, { yaw }: Pick<Harbour, 'yaw'>, all: readonly { readonly x: number; readonly z: number; readonly pine: boolean }[]): IsleShape['trees'] {
  const [s, k] = [Math.sin(yaw), Math.cos(yaw)];
  return all.filter((t) => Math.hypot(t.x - c.x, t.z - c.z) < c.radius + 9).map(({ x, z, pine }, n) => ({ x: (x - c.x) * k - (z - c.z) * s, z: (x - c.x) * s + (z - c.z) * k, h: 5.2 + (n % 3) * 0.9, pine }));
}

const GRASS = 0x71a35f;
const CLIFF = 0xb98a62;
const STONE = 0xe0cda9;
const CREAM = 0xf4e6cc;
const WOOD = 0x8a5636;
const CORAL = 0xf07a5f;
const TEAL = 0x2fa39a;
const WHITE = 0xfffdf5;
const INK = 0x3b3346;
const COAT: Readonly<Record<BeastKind, readonly [number, number]>> = { fox: [0xe0915a, 0xf4e6cc], owl: [0x9d8bbd, 0xf4e6cc], bear: [0xa98262, 0xe6cfa8], dragon: [0x66ab93, 0xf0e0b0], whale: [0x7a9ecb, 0xf4e6cc] };

type Geo = BufferGeometry;
const move = (g: Geo[], x: number, y: number, z: number, yaw = 0, k = 1): Geo[] => g.map((p) => p.scale(k, k, k).rotateY(yaw).translate(x, y, z));

/** A head round its own middle, looking along +z: the block, and what makes its outline. */
function head(kind: BeastKind): Geo[] {
  const [coat, pale] = COAT[kind];
  const both = (make: (s: number) => Geo[]): Geo[] => [-1, 1].flatMap(make);
  switch (kind) {
    case 'fox':
      return [loft([{ z: -1.5, y: 0.1, w: 2.1, h: 1.5, c: 0 }, { z: 1.7, y: 0, w: 2.4, h: 1.5, c: 0 }], coat), loft([{ z: 1.7, y: -0.6, w: 1.2, h: 0.8, c: 0 }, { z: 4, y: -0.75, w: 0.6, h: 0.5, c: 0 }], pale), ...both((s) => [plate([[s * 0.55, 1.4, -0.2], [s * 2.6, 1, -0.3], [s * 2.15, 4.8, -0.6]], 0.8, coat)])];
    case 'bear':
      return [loft([{ z: -1.6, y: 0, w: 2.6, h: 2.2, c: 0.25 }, { z: 1.7, y: 0, w: 2.4, h: 2, c: 0.25 }], coat), block(2.4, 1.7, 1.6, pale, 0, -0.8, 2.3), ...both((s) => [block(1.7, 1.7, 1, coat, s * 2.2, 2.3, -0.4)])];
    case 'dragon':
      return [loft([{ z: -1.3, y: 0.3, w: 1.8, h: 1.5, c: 0 }, { z: 1.2, y: 0.1, w: 1.7, h: 1.2, c: 0 }, { z: 4, y: -0.35, w: 0.9, h: 0.6, c: 0 }], coat), ...both((s) => [limb([[s * 1.1, 1.3, -0.6, 0.5], [s * 1.75, 2.6, -1.5, 0.36], [s * 1.6, 4, -1.8, 0.08]], pale, 3), plate([[s * 1.6, 0.9, -0.6], [s * 3.2, 1.5, -1.6], [s * 1.7, -0.6, -1]], 0.4, coat)])];
    case 'owl':
      return [loft([{ z: -1.9, y: 0.05, w: 2.8, h: 2.1, c: 0.25 }, { z: 1.9, y: 0.05, w: 2.8, h: 2.1, c: 0.25 }], coat), ...both((s) => [block(2.1, 2.3, 0.5, pale, s * 1.2, 0.1, 2), plate([[s * 0.9, 1.9, 0.5], [s * 3, 1.5, 0.2], [s * 2.9, 4.1, -0.2]], 0.8, coat)])];
    case 'whale':
      return [loft([{ z: -5, y: 0.4, w: 4.6, h: 3, c: 0.3 }, { z: 1.4, y: 0.4, w: 4.3, h: 2.7, c: 0.3 }, { z: 3.2, y: 0, w: 3.3, h: 1.8, c: 0.3 }], coat), loft([{ z: -5, y: -1.6, w: 5, h: 1.1, c: 0 }, { z: 2.6, y: -1.6, w: 4.4, h: 1, c: 0 }], pale)];
  }
}

/** A guardian sitting on its tower. */
function sitting(kind: BeastKind): Geo[] {
  const [coat, pale] = COAT[kind];
  const at = SITTING[kind];
  return [limb([[0, -0.1, -0.4, 2.9], [0, 1.6, -0.4, 2.6], [0, at.y - 0.4, 0, 1.5]], (p, n) => (n.z > 0.6 && p.z > 0 ? pale : coat), 6), ...move(head(kind), 0, at.y, at.z, 0, at.size)];
}

/** The beast asleep on its hill, along its own body. */
function lying(kind: BeastKind): Geo[] {
  const [coat] = COAT[kind];
  const turn = BEAST_LOOK - BEAST_TURN + (kind === 'owl' ? 0 : kind === 'whale' ? -0.66 : 0.25);
  if (kind === 'whale') {
    return move([
      loft([{ z: -9, y: 1.3, w: 1.8, h: 1.5, c: 0.2 }, { z: -6.6, y: 2.3, w: 4, h: 2.9, c: 0.25 }, { z: -0.4, y: 2.6, w: 4.7, h: 3.1, c: 0.25 }], coat),
      limb([[0.4, 1.3, -9, 1.5], [1.9, 1.9, -11.8, 1], [3.1, 6.6, -11.8, 0.5]], coat, 4), ...[-1, 1].map((s) => plate([[3.1, 6.2, -11.8], [2.6, 9, -11.8 + s * 3.9], [3, 7.9, -11.8]], 0.7, coat)),
      ...move(head(kind), 0, 3.8, 4, turn),
    ], 0, 0, 1.6);
  }
  const body = loft([{ z: -9.4, y: 1.7, w: 2.6, h: 1.9, c: 0.3 }, { z: -6.6, y: 2.1, w: 4.2, h: 2.4, c: 0.3 }, { z: 1.4, y: 2.5, w: 3.4, h: 2.6, c: 0.3 }, { z: 3.6, y: 2.4, w: 1.8, h: 1.7, c: 0.3 }], coat);
  if (kind === 'dragon') return [body, limb([[0, 3, 1.6, 2.1], [0.2, 6.7, 4.8, 1.35]], coat, 5), ...move(head(kind), 0.5, 7.3, 5.3, turn)];
  if (kind === 'owl') return [body.scale(1, 0.72, 1), limb([[0, 0, 2.8, 3.4], [0, 3, 2.8, 3.4], [0, 6.2, 2.6, 2.4]], coat, 6), ...move(head(kind), 0, 7, 2.6, turn)];
  return [body, ...move(head(kind), 0.1, 5.6, 2.6, turn)];
}
const BACK: Readonly<Record<BeastKind, readonly [number, number, number]>> = { fox: [4.4, -4.6, 3.6], bear: [4.8, -4.6, 3.6], dragon: [4.4, -4.6, 3.6], owl: [3.45, -5.2, 4.4], whale: [5.25, -1.7, 3.3] };
const BEAST_OF: Readonly<Record<ThemeId, BeastKind>> = { library: 'owl', science: 'dragon', sports: 'bear', arts: 'fox', harbour: 'whale' };

/** What the beast wears, and how wide the real one is. */
function landmark(theme: ThemeId): { readonly parts: Geo[]; readonly radius: number } {
  switch (theme) {
    case 'library':
      return { radius: 3.7, parts: [box(8, 1, 6.6, CREAM, 0, 0, -0.8), box(6.4, 4, 5.2, 0xf6ead3, 0, 1, -0.9), gable(6.6, 5.4, 1.5, TEAL).rotateY(Math.PI / 2).translate(0, 5, -0.9), prism(2.4, 2.4, 1.6, 8, CREAM, 0, 5.2, -1.3, true), lathe([[2.4, 0], [2.1, 1], [1.2, 2], [0, 2.4]], 8, TEAL, 0, 6.8, -1.3, false), prism(0.1, 0.5, 1.8, 4, TEAL, 0, 9, -1.3, true)] };
    case 'science':
      return { radius: 3.6, parts: [prism(3.4, 3.5, 1, 8, CREAM, -0.9, 0, -0.6, true), lathe([[3.2, 0], [2.7, 1.7], [1.5, 2.8], [0, 3.3]], 8, 0xcff0e8, -0.9, 1, -0.6, false), lathe([[0.75, 0], [0.8, 4], [0.5, 5.7], [0, 6.8]], 6, WHITE, 2.6, 1.1, 1.5, false), plate([[1.3, 0.8, 1.5], [3.9, 0.8, 1.5], [2.6, 3, 1.5]], 0.3, CORAL)] };
    case 'sports':
      return { radius: 4, parts: [prism(4, 4, 2.5, 10, CREAM, 0, 0, 0, true), prism(4.1, 4, 0.5, 10, CORAL, 0, 2.5, 0), lathe([[4.1, 0], [2.7, 1]], 4, CORAL, 0, 3.7, 0, false, Math.PI - 0.95, 1.9), lathe([[2.7, 1], [4.1, 0]], 4, WHITE, 0, 3.7, 0, false, Math.PI - 0.95, 1.9), ...[-2.6, 2.6].flatMap((x) => [box(0.35, 7, 0.35, INK, x, 0.9, -2.6), box(1.5, 0.8, 0.5, WHITE, x, 7.7, -2.6)])] };
    case 'arts':
      return { radius: 3.8, parts: [alternate(prism(3.8, 3.9, 3.1, 10, 0xf6c445, 0, 0, 0, true), WHITE, 2), alternate(lathe([[4.4, 0], [3.6, 1.7], [1.5, 3.6], [0, 4.1]], 10, 0xf6c445, 0, 3.05, 0, false), WHITE, gore(4)), box(0.12, 2.4, 0.12, INK, 0, 7, 0), box(1.2, 0.8, 0.1, CORAL, 0.6, 8.5, 0)] };
    case 'harbour':
      return { radius: 2.8, parts: [lathe([[1.5, 0], [0.95, 3.6], [1.1, 7.6]], 6, 0xa9dfee, 0.7, 0.4, -0.6, false), prism(2, 1.1, 0.9, 8, WHITE, 0.7, 7.7, -0.6), box(1.3, 1.2, 1.3, 0xfff1c8, 0.7, 8.7, -0.6), lathe([[1.5, 0], [0.8, 0.9], [0, 1.6]], 6, 0xe5484d, 0.7, 9.9, -0.6, false), prism(1.4, 1.5, 2, 6, CREAM, -1.5, 0.3, 1.1, true), lathe([[1.8, 0], [0, 1.4]], 6, 0xe5484d, -1.5, 2.3, 1.1, false)] };
  }
}

/** The Timekeeper: a stone wizard as tall as a tower, his clock before him, his hat bent. */
function timekeeper(): Geo[] {
  return [
    lathe([[2.9, 0.7], [2.3, 7.6], [2.15, 13.6], [1.2, 15.4]], 8, 0xf0e4cb, 0, 0, 0, false), prism(1.95, 1.95, 0.4, 10, WHITE).rotateX(Math.PI / 2 + 0.16).translate(0, 10.2, 2.5),
    block(2.6, 2.4, 2.4, 0xfffaf0, 0, 15.8, 0.3), prism(2.7, 2.9, 0.5, 8, TEAL, 0, 17, 0),
    limb([[0, 17.4, 0, 1.75], [0.1, 19.4, -0.1, 1.1], [0.9, 21, -0.1, 0.65], [2.3, 21.2, 0, 0.25]], TEAL, 6),
  ];
}

/** The harbour: both arms of the wall, a guardian on each tower, the boat-roofed gate behind. */
function harbour(radius: number, guard: BeastKind): Geo[] {
  const out: Geo[] = [];
  const foot = WATER_Y - 0.4;
  for (const side of [-1, 1] as const) {
    const line = wallLine(radius, side, 8.5);
    out.push(limb(line.map(({ u, v }) => [v, foot, u + radius, 2.4, (WALL.top - foot) / 2.4 / Math.SQRT1_2] as const), STONE, 4));
    out.push(...move([prism(WALL.r * 0.84, WALL.r, MOUTH.top - foot, 8, STONE, 0, foot, 0), ...move(sitting(guard), 0, MOUTH.top, 0)], side * WALL.v, 0, radius + WALL.u, -side * MOUTH.turn));
  }
  out.push(box(0.6, 5.2, 0.6, WOOD, -2.5, 0, radius), box(0.6, 5.2, 0.6, WOOD, 2.5, 0, radius), prism(2.5, 3.3, 1.9, 6, CORAL).scale(1, 1, 0.5).translate(0, 5, radius));
  out.push(box(17, 3, 5, STONE, 0, -3, radius + 2.4));
  return out;
}

/** The land: a cut cliff out to its headlands under a lawn. */
function land({ radius, count }: IsleShape): Geo {
  const n = 18;
  const rim = Array.from({ length: n }, (_, i) => {
    const d = (i / n) * Math.PI * 2 - Math.PI;
    const o = count === null ? 0 : headland(d, radius);
    const at = (r: number, y: number): Vector3 => new Vector3(Math.sin(d) * r, y, Math.cos(d) * r);
    return { top: at(radius + o, Math.min(1, o / 5) * 1.7), foot: at(radius + o + 1.6 + (i % 2) * 1.4, WATER_Y - 0.4) };
  });
  const pos: number[] = [];
  const col: number[] = [];
  const tri = (a: Vector3, b: Vector3, c: Vector3, hex: number): void => {
    for (const p of [a, b, c]) pos.push(p.x, p.y, p.z), col.push(...rgb(hex));
  };
  const mid = new Vector3(0, 0.6, 0);
  rim.forEach((a, i) => {
    const b = rim[(i + 1) % n]!;
    tri(mid, a.top, b.top, GRASS), tri(a.top, a.foot, b.foot, CLIFF), tri(a.top, b.foot, b.top, CLIFF);
  });
  return painted(pos, col);
}
const rgb = (hex: number): number[] => [16, 8, 0].map((s) => (((hex >> s) & 255) / 255) ** 2.2);

/** The surf at the foot of everything that stands in the sea: a low white wall of uneven teeth. */
function surf(shape: IsleShape): Geo {
  const { radius, count } = shape;
  const ring = Array.from({ length: 30 }, (_, i) => {
    const d = (i / 30) * Math.PI * 2;
    const r = radius + (count === null ? 0 : headland(d > Math.PI ? d - Math.PI * 2 : d, radius)) + 3.2;
    return [Math.sin(d) * r, Math.cos(d) * r] as const;
  });
  const towers = [-1, 1].map((s) => Array.from({ length: 8 }, (_, i) => [s * WALL.v + Math.sin((i / 8) * Math.PI * 2) * 5, radius + WALL.u + Math.cos((i / 8) * Math.PI * 2) * 5] as const));
  const pos: number[] = [];
  for (const line of [ring, ...towers]) line.forEach(([x, z], i) => {
    const [a, b] = line[(i + 1) % line.length]!;
    const y = WATER_Y - 0.3;
    const [h, k] = [i, i + 1].map((j) => 0.75 + 0.5 * Math.abs(Math.sin((j % line.length) * 2.3)));
    pos.push(x, y, z, a, y, b, a, y + k!, b, x, y, z, a, y + k!, b, x, y + h!, z);
  });
  return painted(pos, pos.map(() => 1));
}

/** `g` bare (place and colour) without the faces that look down: from a boat nobody sees them. */
function facesUp(g: Geo): Geo {
  const [p, c] = [g.getAttribute('position'), g.getAttribute('color')];
  const [pos, col]: [number[], number[]] = [[], []];
  const [a, b, d] = [new Vector3(), new Vector3(), new Vector3()];
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i), b.fromBufferAttribute(p, i + 1).sub(a), d.fromBufferAttribute(p, i + 2).sub(a);
    if (b.cross(d).normalize().y < -0.6) continue;
    for (let k = i; k < i + 3; k++) pos.push(p.getX(k), p.getY(k), p.getZ(k)), col.push(c.getX(k), c.getY(k), c.getZ(k));
  }
  return painted(pos, col).deleteAttribute('surface');
}

/** The shape in its port's frame (+z out to sea), standing on y 0 at the waterline; `foam` 1 on its surf. */
export function isleShape(shape: IsleShape): BufferGeometry {
  const { radius, count, theme, main, guard } = shape;
  const parts: Geo[] = [land(shape), ...harbour(radius, guard)];
  if (theme && count !== null) {
    const kind = BEAST_OF[theme];
    const s = beastScale(radius);
    const [u, v] = beastSpot(count, radius, 0, 0, kind === 'whale');
    const m = new Matrix4().compose(new Vector3(v, -0.05, u), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), BEAST_TURN), new Vector3(s, s, s));
    parts.push(...lying(kind).map((g) => g.applyMatrix4(m)));
    const [y, z, room] = BACK[kind];
    const back = new Vector3(0, y, z).applyMatrix4(m);
    const wear = landmark(theme);
    parts.push(...move(wear.parts, back.x, back.y - 0.1, back.z, Math.atan2(-back.x, -back.z), Math.min(1.1, (room * s) / wear.radius)));
    const { at: [au, av], k, turn } = seaArch(radius);
    parts.push(...move([limb([[-3.9, -3.4, 0, 1.9], [-3, 1.6, 0, 1.6], [0, 3.8, 0, 1.4], [2.7, 1.4, 0, 1.4], [3.4, -3.4, 0, 1.7]], CLIFF, 4)], av, 0, au, turn, k));
  } else if (main) {
    parts.push(...move(timekeeper(), 0, 1.6, -(radius - 4.5)), ...([[-9, 9, TEAL], [10, 8, 0x8e6bb8], [-13, -6, CORAL]] as const).flatMap(([x, z, roof]) => [box(4, 3, 4, CREAM, x, 0, z), prism(0.2, 3.3, 2, 4, roof, x, 3, z)]));
  }
  for (const t of shape.trees) {
    if (t.pine) parts.push(prism(0, t.h * 0.3, t.h * 0.9, 5, 0x3f8f5c, t.x, t.h * 0.12, t.z, true));
    else parts.push(lathe([[0.2 * t.h, 0.34 * t.h], [0.36 * t.h, 0.66 * t.h], [0, t.h]], 5, 0x5db761, t.x, 0, t.z, false), prism(0.35, 0.35, t.h * 0.4, 3, WOOD, t.x, 0, t.z, true));
  }
  const bare = (g: Geo, foam: number): Geo => {
    const flat = facesUp(g.index ? g.toNonIndexed() : g);
    const { count: n } = flat.getAttribute('position');
    return flat.setAttribute('foam', flat.getAttribute('position').clone().copyArray(new Float32Array(n * 3).fill(foam)));
  };
  return mergeGeometries([...parts.map((g) => bare(g, 0)), bare(surf(shape), 1)])!.translate(0, -WATER_Y, 0);
}

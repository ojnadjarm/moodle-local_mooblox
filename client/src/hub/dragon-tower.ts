import { Color, Vector3, type BufferGeometry } from 'three';
import { alternate, bakeAo, gore, lathe, prism } from '../world/landmarks/shapes';
import { block, join, limb, painted, plate, tag } from '../world/loft';
import { Surface, type SurfaceId } from '../world/surfaces';

/** The stone tower the great dragon holds, her egg in the hall at its foot. Its own frame: y up from the mound, the axis in the middle, the door towards +z. */

const DEG = Math.PI / 180;
/** Heights (m): the hall's eaves, the shaft's foot over the hall's roof, the crown. */
export const H = { eaves: 6.4, shaft: 9.0, deck: 25 } as const;
/** Bearing of the hall's door (degrees from +x towards +z). */
export const DOOR = 90;
export const HALL = { r: 5.7, inner: 5.0 } as const;
const DECK_R = 4.7;
/** Whether (`x`, `z`) from the tower's axis is in the hall. */
export const inHall = (x: number, z: number): boolean => Math.hypot(x, z) < HALL.inner;
/** How far the paving round her tower reaches from its axis (m). */
export const PAVED = 7.9;
const STONE = { hi: 0xf8efdc, lo: 0xe3d2b2, trim: 0xf4e6cc, trimLo: 0xd2bc9a } as const;
const TEAL = { hi: 0x2fa39a, lo: 0x1f7a78 } as const;
const GLASS = 0x3d5877;

const as = (s: SurfaceId, ...g: BufferGeometry[]): BufferGeometry[] => g.map((x) => tag(x, s));
const polar = (deg: number, r: number, y: number): Vector3 => new Vector3(Math.cos(deg * DEG) * r, y, Math.sin(deg * DEG) * r);
const mix = (a: number, b: number, t: number): number => a + (b - a) * Math.min(1, Math.max(0, t));
const smooth = (a: number, b: number, t: number): number => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };

/** A flat four-cornered face turned towards `to`. */
export function face(q: readonly Vector3[], to: Vector3, colour: number): BufferGeometry {
  const n = q[1]!.clone().sub(q[0]!).cross(q[2]!.clone().sub(q[0]!));
  const [a, b, c, d] = n.dot(to.clone().sub(q[0]!)) < 0 ? [...q].reverse() : q;
  const k = new Color(colour);
  const v = [a!, b!, c!, a!, c!, d!];
  return painted(v.flatMap((e) => [e.x, e.y, e.z]), v.flatMap(() => [k.r, k.g, k.b]));
}

/** The tower's outer radius at height `y`: hall, the slope of its roof, the shaft, and the flare under the crown. */
export function wallR(y: number): number {
  if (y < H.eaves) return HALL.r;
  if (y < H.shaft) return mix(HALL.r, 3.8, (y - H.eaves) / (H.shaft - H.eaves));
  return mix(3.8, 2.9, (y - H.shaft) / 12) + smooth(22, H.deck, y) * 1.4;
}

/** Half width of the door at height `y`: a pointed arch. */
export const DOOR_SIZE = { half: 1.95, spring: 2.9, top: 5.4 } as const;
export const doorHalf = (y: number): number => (y < DOOR_SIZE.spring ? DOOR_SIZE.half : DOOR_SIZE.half * Math.sqrt(Math.max(0, 1 - ((y - DOOR_SIZE.spring) / (DOOR_SIZE.top - DOOR_SIZE.spring)) ** 1.7)));

/** A wall ring from the door's one side round to the other. */
const ringAt = (y: number, r: number, sides: number): Vector3[] => {
  const a = Math.asin(Math.min(1, doorHalf(y) / r)) / DEG;
  return Array.from({ length: sides + 1 }, (_, i) => polar(DOOR + a + ((360 - 2 * a) * i) / sides, r, y));
};
export const DOOR_YS = [0, 1.45, 2.9, 3.9, 4.6, 5.1, 5.4] as const;

/** The hall: cut-stone drum with a pointed door. */
function hall(): BufferGeometry[] {
  const out: BufferGeometry[] = [];
  const ys = [...DOOR_YS, H.eaves];
  const sides = 14;
  for (let k = 0; k + 1 < ys.length; k++) {
    const [lo, hi] = [ringAt(ys[k]!, HALL.r, sides), ringAt(ys[k + 1]!, HALL.r, sides)];
    for (let i = 0; i < sides; i++) {
      const far = lo[i]!.clone().multiplyScalar(5);
      out.push(...as(Surface.rock, face([lo[i]!, lo[i + 1]!, hi[i + 1]!, hi[i]!], far, (i + k) % 2 ? STONE.lo : STONE.hi)));
    }
    // The thickness of the wall in the door.
    for (const i of [0, sides]) {
      const inner = [ringAt(ys[k]!, HALL.inner, sides)[i]!, ringAt(ys[k + 1]!, HALL.inner, sides)[i]!];
      if (ys[k]! < DOOR_SIZE.top) out.push(...as(Surface.rock, face([lo[i]!, hi[i]!, inner[1]!, inner[0]!], new Vector3(0, 1.5, HALL.r), STONE.trimLo)));
    }
  }
  // The foot course.
  const course = (y: number, h: number, r: number, c: number): void => {
    const n = 14;
    const [a, b] = [ringAt(y, r, n), ringAt(y + h, r, n)];
    const [c0, c1] = [ringAt(y, HALL.r - 0.05, n), ringAt(y + h, HALL.r - 0.05, n)];
    for (let i = 0; i < n; i++) out.push(...as(Surface.rock, face([a[i]!, a[i + 1]!, b[i + 1]!, b[i]!], a[i]!.clone().multiplyScalar(5), c), face([b[i]!, b[i + 1]!, c1[i + 1]!, c1[i]!], new Vector3(0, 99, 0), c)));
    for (const i of [0, n]) out.push(...as(Surface.rock, face([a[i]!, b[i]!, c1[i]!, c0[i]!], new Vector3(0, y, HALL.r + 2), c)));
  };
  course(0, 0.75, HALL.r + 0.35, STONE.trimLo);
  // Buttresses.
  for (const a of [142, 200, 270, 340, 38]) {
    const at = (r: number, y: number): readonly [number, number, number] => { const q = polar(a, r, y); return [q.x, q.y, q.z]; };
    out.push(...as(Surface.rock, limb([[...at(HALL.r + 0.55, -0.1), 0.72], [...at(HALL.r + 0.3, 3.4), 0.56], [...at(HALL.r + 0.05, 5.9), 0.42]], (_, n) => (n.y > 0.05 ? STONE.trim : STONE.trimLo), 5)));
  }
  return out;
}

/** The hall's teal roof, up to the shaft. */
function roof(): BufferGeometry[] {
  const scales = alternate(lathe([[HALL.r + 0.85, 0], [HALL.r + 0.75, 0.28], [HALL.r - 0.25, 1.1], [4.45, 2.15], [3.5, 3.0]], 14, TEAL.hi, 0, H.eaves + 0.02, 0, false, Math.PI / 14), TEAL.lo, gore(5));
  const soffit = Array.from({ length: 14 }, (_, i) => { const [a, b] = [(i * 360) / 14, ((i + 1) * 360) / 14]; return face([polar(a, HALL.inner, H.eaves), polar(b, HALL.inner, H.eaves), polar(b, HALL.r + 0.85, H.eaves), polar(a, HALL.r + 0.85, H.eaves)], new Vector3(0, -50, 0), TEAL.lo); });
  return [...as(Surface.roof, scales), ...soffit, ...as(Surface.rock, prism(HALL.r + 0.55, HALL.r + 0.1, 0.5, 14, STONE.trim, 0, H.eaves - 0.35, 0, true)), ...as(Surface.rock, prism(3.85, 4.15, 0.42, 12, STONE.trim, 0, H.shaft - 0.1, 0))];
}

/** The shaft: big stones in courses, ribs that carry the crown. */
function shaft(): BufferGeometry[] {
  const out: BufferGeometry[] = [];
  const ys = [H.shaft, 10.8, 12.6, 14.4, 16.2, 18.0, 19.8, 21.4, 22.8, 24, H.deck];
  const n = 12;
  const [pos, col, k] = [[] as number[], [] as number[], new Color()];
  for (let i = 0; i + 1 < ys.length; i++) for (let j = 0; j < n; j++) {
    const at = (a: number, y: number): Vector3 => polar((a * 360) / n, wallR(y), y);
    const [a, b, c, d] = [at(j, ys[i]!), at(j + 1, ys[i]!), at(j + 1, ys[i + 1]!), at(j, ys[i + 1]!)];
    k.set((i + j) % 2 ? STONE.lo : STONE.hi);
    for (const q of [a, c, b, a, d, c]) pos.push(q.x, q.y, q.z), col.push(k.r, k.g, k.b);
  }
  out.push(...as(Surface.rock, painted(pos, col)));
  // Corbels under the crown: carved teeth.
  for (let j = 0; j < 12; j++) {
    const a = (j + 0.5) * 30;
    const [q, r, s] = [polar(a, wallR(22) - 0.1, 22), polar(a, 3.7, 23.8), polar(a, DECK_R - 0.25, H.deck - 0.05)];
    out.push(...as(Surface.rock, limb([[q.x, q.y, q.z, 0.12], [r.x, r.y, r.z, 0.34], [s.x, s.y, s.z, 0.46]], (_, m) => (m.y < -0.3 ? STONE.trimLo : STONE.trim), 4)));
  }
  return out;
}

/** The crown: a stone floor behind battlements. */
function crown(): BufferGeometry[] {
  const out = as(Surface.rock, prism(DECK_R + 0.15, DECK_R - 0.25, 0.45, 12, STONE.trim, 0, H.deck, 0));
  for (let j = 0; j < 10; j++) {
    const q = polar((j + 0.5) * 36, DECK_R - 0.3, 0);
    out.push(...as(Surface.rock, block(0.75, 1.5, 1.7, j % 2 ? STONE.trim : STONE.hi, 0, 0, 0, 1).rotateY(-(j + 0.5) * 36 * DEG).translate(q.x, H.deck + 1.15, q.z)));
  }
  return out;
}

const WINDOWS = [[108, 12.6, 0.8], [80, 18.6, 0.75], [240, 14.5, 0.8]] as const;
/** A pointed pane `w` wide, `h` high, standing on the wall at bearing `a`, height `y`, `d` m proud of it. */
function pane(a: number, y: number, w: number, h: number, d: number, colour: number, thick = 0.12): BufferGeometry {
  const r = (Math.min(wallR(y), wallR(y + h)) + Math.max(wallR(y), wallR(y + h))) / 2 * Math.cos(Math.PI / 14) + d;
  const pts = [[-w / 2, 0], [w / 2, 0], [w / 2, h * 0.62], [w * 0.28, h * 0.86], [0, h], [-w * 0.28, h * 0.86], [-w / 2, h * 0.62]];
  const lean = (wallR(y + h) - wallR(y)) / h;
  return plate(pts.map(([x, q]) => [r + lean * (q! - h / 2), y + q!, -x!] as const), thick, colour).rotateY(-a * DEG);
}
/** Pointed windows up the shaft. */
const windows = (): BufferGeometry[] => WINDOWS.flatMap(([a, y, w]) => [...as(Surface.rock, pane(a, y - 0.2, w + 0.5, w * 2.2 + 0.5, 0.02, STONE.trim, 0.2)), pane(a, y, w, w * 2.2, 0.1, GLASS)]);

/** `n` spots along the door's arch, from its left foot over the top to its right one: x, y and how it leans. */
function archSpots(n: number): { x: number; y: number; turn: number }[] {
  const line = [[-1, 0.9], [-1, 2.9]].map(([s, y]) => new Vector3(s! * (DOOR_SIZE.half + 0.42), y!, 0));
  for (let k = 1; k < 12; k++) {
    const a = Math.PI - (k / 12) * Math.PI;
    line.push(new Vector3(Math.cos(a) * (DOOR_SIZE.half + 0.42), DOOR_SIZE.spring + Math.sin(a) ** 0.92 * (DOOR_SIZE.top - DOOR_SIZE.spring + 0.42), 0));
  }
  line.push(new Vector3(DOOR_SIZE.half + 0.42, 2.9, 0), new Vector3(DOOR_SIZE.half + 0.42, 0.9, 0));
  const at: number[] = [0];
  for (let i = 1; i < line.length; i++) at.push(at[i - 1]! + line[i]!.distanceTo(line[i - 1]!));
  const total = at.at(-1)!;
  return Array.from({ length: n }, (_, k) => {
    const d = n === 1 ? total / 2 : (total * (k + 0.5)) / n;
    const i = Math.max(1, at.findIndex((q) => q >= d));
    const t = (d - at[i - 1]!) / (at[i]! - at[i - 1]!);
    const q = line[i - 1]!.clone().lerp(line[i]!, t);
    const e = line[i]!.clone().sub(line[i - 1]!);
    return { x: q.x, y: q.y, turn: Math.atan2(e.y, e.x) };
  });
}
/** How far out the arch's face lies at `x` off the door's middle. */
const archZ = (x: number, d: number): number => Math.sqrt(Math.max(0, (HALL.r + d) ** 2 - x * x));

/** The door's stone arch: one voussoir per run of its line, proud of the wall. */
function arch(): BufferGeometry[] {
  const spots = archSpots(19);
  return spots.flatMap(({ x, y, turn }, k) => {
    const g = (k % 2 ? block(0.76, 1.0, 0.68, STONE.trim, 0, 0, 0) : block(0.74, 0.92, 0.6, 0xe9d6b2, 0, 0, 0)).rotateZ(turn).translate(x, y, archZ(x, 0.12));
    return as(Surface.rock, g);
  });
}

export const hallStones = (): BufferGeometry[] => [...hall(), ...arch()];
/** The hall's outer wall: in the dragon's own draw, which leaves it out where it would stand between the camera and a child in the hall. */
export const hallShell = (): BufferGeometry => bakeAo(join(hallStones()), 0, 3.2, 0.22);

/** The tower over the hall, its roof, and a paved ring round its foot. */
export function dragonTower(): BufferGeometry {
  const ring: BufferGeometry[] = [];
  for (let i = 0; i < 14; i++) {
    const [a, b] = [(i / 14) * 360, ((i + 1) / 14) * 360];
    ring.push(tag(face([polar(a, 5, 0.05), polar(b, 5, 0.05), polar(b, PAVED, 0.05), polar(a, PAVED, 0.05)], new Vector3(0, 50, 0), i % 2 ? 0xd7dde1 : 0xc4ccd3), Surface.paving));
  }
  return join([...roof(), ...shaft(), ...crown(), ...windows(), ...ring]);
}

/** The paved way from the ring round the tower to the stair's top, `from` to `to` m before the middle of her ground. */
export function dragonWay(from: number, to: number): BufferGeometry[] {
  const n = 8;
  const d = (to - from) / n;
  return Array.from({ length: n }, (_, k) => tag(block(3.4, 0.16, d - 0.08, k % 2 ? 0xd7dde1 : 0xc4ccd3, 0, 0, from + (k + 0.5) * d), Surface.paving));
}

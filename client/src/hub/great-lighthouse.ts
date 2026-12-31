import { BufferAttribute, CatmullRomCurve3, Color, SphereGeometry, Vector3, type BufferGeometry } from 'three';
import { alternate, bakeAo, box, cone, facet, gore, lathe, prism } from '../world/landmarks/shapes';
import { block, join, limb, loft, painted, plate, skin, tag, type Paint } from '../world/loft';
import type { LookPalette } from '../world/look';
import { seededRandom } from '../world/random';
import { Surface, type SurfaceId } from '../world/surfaces';

/**
 * ROUGH: the hub's one great lighthouse: a red dragon wound up a sea tower, her back the stair, her jaws the lamp, her egg in the
 * hall at its foot. Its own frame: y up from the walk, +z out to sea, +x to the right of one who looks out (port frame v, u).
 */

export type P3 = readonly [number, number, number];
const DEG = Math.PI / 180;
/** Where it stands (port frame): off the tip of the lagoon's arm, on a crag of its own. */
export const GREAT = { u: 56.5, v: 25.5 } as const;
/** Heights (m): the hall's eaves, the shaft's foot over the hall's roof, the lookout, the middle of the head. */
export const H = { eaves: 6.4, shaft: 9.2, deck: 22.4, head: 34.3 } as const;
/** Bearings in the tower's frame (degrees from +x towards +z): the hall's door towards the walk, the dragon's back. */
export const DOOR = -90;
const BACK = -43;
const HALL = { r: 5.7, inner: 4.75, floor: 0.12 } as const;
const DECK_R = 5.1;
const CREST = { hi: 0xffbc4a, lo: 0xff9f35 } as const;

export const RED = { hi: 0xe8553c, mid: 0xd4472f, lo: 0xa9332b, gold: 0xf4c04a, goldLo: 0xd99b33, web: 0xf59a35, webLo: 0xd8702a, horn: 0xf6ead3, hornLo: 0xd2bc9a, ink: 0x2b2030, mouth: 0x8e2f34 } as const;
const STONE = { hi: 0xf8efdc, lo: 0xe3d2b2, trim: 0xf4e6cc, trimLo: 0xd2bc9a, rock: 0xa79bb4, rockLo: 0x7f769a } as const;
const TEAL = { hi: 0x2fa39a, lo: 0x1f7a78 } as const;
const [BRASS, INK, GLASS] = [0xd9a441, 0x2f3440, 0x3d5877];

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

/** A round body along `path`, scaled in rows: `skinOf` paints ring `i`, side `j` (0 at the right, a quarter turn on top) with normal `n`. */
function tube(path: readonly (Vector3 & { r?: number })[], radii: readonly number[], sides: number, skinOf: (i: number, j: number, n: Vector3) => number, flat = 1): BufferGeometry {
  const [pos, col, k] = [[] as number[], [] as number[], new Color()];
  const rings = path.map((c, i) => {
    const t = path[Math.min(path.length - 1, i + 1)]!.clone().sub(path[Math.max(0, i - 1)]!).normalize();
    const side = new Vector3(0, 1, 0).cross(t);
    if (side.lengthSq() < 1e-3) side.set(1, 0, 0);
    side.normalize();
    const up = t.clone().cross(side);
    return Array.from({ length: sides }, (_, j) => {
      const a = ((j + 0.5 + (i % 2 ? 0.25 : -0.25)) / sides) * Math.PI * 2;
      return c.clone().addScaledVector(side, Math.cos(a) * radii[i]!).addScaledVector(up, Math.sin(a) * radii[i]! * flat);
    });
  });
  const [n, e] = [new Vector3(), new Vector3()];
  const tri = (a: Vector3, b: Vector3, c: Vector3, mid: Vector3, i: number, j: number): void => {
    n.subVectors(b, a).cross(e.subVectors(c, a)).normalize();
    if (n.dot(e.copy(a).add(b).add(c).divideScalar(3).sub(mid)) < 0) [b, c] = [c, b], n.negate();
    k.set(skinOf(i, j, n));
    for (const p of [a, b, c]) pos.push(p.x, p.y, p.z), col.push(k.r, k.g, k.b);
  };
  for (let i = 0; i + 1 < rings.length; i++) {
    const mid = path[i]!.clone().add(path[i + 1]!).multiplyScalar(0.5);
    for (let j = 0; j < sides; j++) {
      const [a, b, c, d] = [rings[i]![j]!, rings[i]![(j + 1) % sides]!, rings[i + 1]![(j + 1) % sides]!, rings[i + 1]![j]!];
      if (i % 2) tri(a, b, c, mid, i, j * 2), tri(a, c, d, mid, i, j * 2 + 1);
      else tri(a, b, d, mid, i, j * 2), tri(b, c, d, mid, i, j * 2 + 1);
    }
  }
  return painted(pos, col);
}

// ------------------------------------------------------------------ the tower

/** The tower's outer radius at height `y`: hall, the slope of its roof, the shaft, and the flare under the lookout. */
function wallR(y: number): number {
  if (y < H.eaves) return HALL.r;
  if (y < H.shaft) return mix(HALL.r, 3.7, (y - H.eaves) / (H.shaft - H.eaves));
  return mix(3.7, 2.75, (y - H.shaft) / 9) + smooth(18.6, H.deck, y) * 2.0;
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

/** The hall: cut-stone drum with a pointed door, a tall window towards the boats and one towards the town, a teal roof. */
function hall(p: LookPalette): BufferGeometry[] {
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
      if (ys[k]! < DOOR_SIZE.top) out.push(...as(Surface.rock, face([lo[i]!, hi[i]!, inner[1]!, inner[0]!], new Vector3(0, 1.5, -HALL.r), STONE.trimLo)));
    }
  }
  // Foot, a string course and the cornice under the eaves.
  const course = (y: number, h: number, r: number, c: number): void => {
    const n = 14;
    const [a, b] = [ringAt(y, r, n), ringAt(y + h, r, n)];
    const [c0, c1] = [ringAt(y, HALL.r - 0.05, n), ringAt(y + h, HALL.r - 0.05, n)];
    for (let i = 0; i < n; i++) out.push(...as(Surface.rock, face([a[i]!, a[i + 1]!, b[i + 1]!, b[i]!], a[i]!.clone().multiplyScalar(5), c), face([b[i]!, b[i + 1]!, c1[i + 1]!, c1[i]!], new Vector3(0, 99, 0), c)));
    for (const i of [0, n]) out.push(...as(Surface.rock, face([a[i]!, b[i]!, c1[i]!, c0[i]!], new Vector3(0, y, -HALL.r - 2), c)));
  };
  course(0, 0.75, HALL.r + 0.35, p.stoneDark);
  out.push(...as(Surface.rock, prism(HALL.r + 0.55, HALL.r + 0.1, 0.5, 14, STONE.trim, 0, H.eaves - 0.35, 0)));
  // Buttresses, but none by the door or behind the tail's first steps.
  for (const a of [-40, 8, 56, 104, 172]) {
    const at = (r: number, y: number): readonly [number, number, number] => { const q = polar(a, r, y); return [q.x, q.y, q.z]; };
    out.push(...as(Surface.rock, limb([[...at(HALL.r + 0.55, -0.1), 0.72], [...at(HALL.r + 0.3, 3.4), 0.56], [...at(HALL.r + 0.05, 5.9), 0.42]], (_, n) => (n.y > 0.05 ? STONE.trim : STONE.trimLo), 5)));
  }
  // The roof: teal scales, bulging, up to the shaft.
  const roof = alternate(lathe([[HALL.r + 0.85, 0], [HALL.r + 0.75, 0.28], [HALL.r - 0.25, 1.1], [4.45, 2.15], [3.5, 3.0]], 14, TEAL.hi, 0, H.eaves + 0.02, 0, false, Math.PI / 14), TEAL.lo, gore(5));
  out.push(...as(Surface.roof, roof), ...as(Surface.rock, prism(3.85, 4.15, 0.42, 12, STONE.trim, 0, H.shaft - 0.1, 0)));
  return out;
}

/** The shaft: big stones in courses, ribs that carry the lookout, brass bands. */
function shaft(): BufferGeometry[] {
  const out: BufferGeometry[] = [];
  const ys = [H.shaft, 10.6, 12.1, 13.6, 15.1, 16.6, 18.1, 19.4, 20.5, 21.5, H.deck];
  const n = 12;
  const [pos, col, k] = [[] as number[], [] as number[], new Color()];
  for (let i = 0; i + 1 < ys.length; i++) for (let j = 0; j < n; j++) {
    const at = (a: number, y: number): Vector3 => polar((a * 360) / n, wallR(y), y);
    const [a, b, c, d] = [at(j, ys[i]!), at(j + 1, ys[i]!), at(j + 1, ys[i + 1]!), at(j, ys[i + 1]!)];
    k.set((i + j) % 2 ? STONE.lo : STONE.hi);
    for (const q of [a, c, b, a, d, c]) pos.push(q.x, q.y, q.z), col.push(k.r, k.g, k.b);
  }
  out.push(...as(Surface.rock, painted(pos, col)));
  // Corbels under the lookout: carved teeth.
  for (let j = 0; j < 12; j++) {
    const a = (j + 0.5) * 30;
    const [q, r, s] = [polar(a, wallR(19) - 0.1, 19), polar(a, 4.1, 21), polar(a, DECK_R - 0.25, H.deck - 0.05)];
    out.push(...as(Surface.rock, limb([[q.x, q.y, q.z, 0.12], [r.x, r.y, r.z, 0.34], [s.x, s.y, s.z, 0.46]], (_, m) => (m.y < -0.3 ? STONE.trimLo : STONE.trim), 4)));
  }
  return out;
}

/** The lookout: a stone deck, posts with a brass rail between them, a telescope on the rainbows. */
function deck(): { base: BufferGeometry[]; fine: BufferGeometry[] } {
  const base = as(Surface.rock, prism(DECK_R + 0.15, DECK_R - 0.25, 0.4, 16, STONE.trim, 0, H.deck, 0));
  const fine: BufferGeometry[] = [];
  const top = H.deck + 0.4;
  for (let j = 0; j < 16; j++) {
    const a = (j + 0.5) * 22.5;
    const [q, r] = [polar(a, DECK_R - 0.12, 0), polar(a + 22.5, DECK_R - 0.12, 0)];
    base.push(...as(Surface.rock, block(0.42, 1.05, 0.42, STONE.trim, 0, 0, 0, 1.2).rotateY(-a * DEG).translate(q.x, top + 0.52, q.z)));
    fine.push(cone(0.26, 0.3, 4, BRASS, q.x, top + 1.04, q.z));
    for (const y of [0.45, 0.88]) fine.push(limb([[q.x, top + y, q.z, 0.07], [r.x, top + y, r.z, 0.07]], BRASS, 4));
  }
  const scope = polar(80, 3.6, top);
  for (let k = 0; k < 3; k++) fine.push(...as(Surface.wood, box(0.08, 1.3, 0.08, 0x8a5636).rotateZ(0.22).rotateY(k * 2.094).translate(scope.x + Math.cos(k * 2.094) * 0.14, top, scope.z - Math.sin(k * 2.094) * 0.14)));
  fine.push(prism(0.13, 0.2, 1.7, 8, BRASS).rotateX(Math.PI / 2 - 0.12).translate(scope.x, top + 1.35, scope.z - 0.3));
  return { base, fine };
}

/** Pointed windows up the shaft beside her stair, and the two of the hall: stone frames; the panes shine at night. */
const WINDOWS = [[-75, 11.2, 0.8], [-20, 16.7, 0.8], [148, 12.9, 0.8], [120, 18.2, 0.75], [205, 15.6, 0.8]] as const;
const HALL_WINDOWS = [[140, 2.9, 1.5], [197, 2.6, 1.5]] as const;
/** A pointed pane `w` wide, `h` high, standing on the wall at bearing `a`, height `y`, `d` m proud of it. */
function pane(a: number, y: number, w: number, h: number, d: number, colour: number, thick = 0.12): BufferGeometry {
  const r = (Math.min(wallR(y), wallR(y + h)) + Math.max(wallR(y), wallR(y + h))) / 2 * Math.cos(Math.PI / 14) + d;
  const pts = [[-w / 2, 0], [w / 2, 0], [w / 2, h * 0.62], [w * 0.28, h * 0.86], [0, h], [-w * 0.28, h * 0.86], [-w / 2, h * 0.62]];
  const lean = (wallR(y + h) - wallR(y)) / h;
  return plate(pts.map(([x, q]) => [r + lean * (q! - h / 2), y + q!, -x!] as const), thick, colour).rotateY(-a * DEG);
}
function windows(): BufferGeometry[] {
  return [
    ...WINDOWS.flatMap(([a, y, w]) => [...as(Surface.rock, pane(a, y - 0.2, w + 0.5, w * 2.2 + 0.5, 0.02, STONE.trim, 0.2)), pane(a, y, w, w * 2.2, 0.1, GLASS)]),
    ...HALL_WINDOWS.flatMap(([a, y, w]) => as(Surface.rock, pane(a, y - 0.22, w + 0.55, w * 1.95 + 0.55, 0.05, STONE.trim, 0.26))),
  ];
}
/** The panes that shine: the shaft's, and the hall's in the colour of the egg's fire. */
export const shaftPanes = (): BufferGeometry[] => WINDOWS.map(([a, y, w]) => pane(a, y, w, w * 2.2, 0.13, 0xffb552));
export const hallPanes = (): BufferGeometry[] => HALL_WINDOWS.flatMap(([a, y, w]) => [pane(a, y, w, w * 1.95, 0.16, 0xffffff)]);
const hallBars = (): BufferGeometry[] => HALL_WINDOWS.flatMap(([a, y, w]) => [0.33, 0.66].map((t) => { const q = polar(a, HALL.r + 0.2, y + w * 1.95 * t - 0.15); return block(0.08, 0.08, w, INK, 0, 0, 0).rotateY(-a * DEG).translate(q.x, q.y, q.z); }));

/** The crag she built on: cut sea rock in ledges, turf on top where it meets the arm, boulders at its foot. */
function crag(p: LookPalette): BufferGeometry[] {
  const random = seededRandom(0x3319);
  const n = 18;
  const wob = Array.from({ length: n }, () => 0.9 + random() * 0.24);
  const ring = (y: number, r: number, k: number): Vector3[] => Array.from({ length: n }, (_, i) => polar(((i + (k % 2) * 0.5) / n) * 360, r * mix(1, wob[(i + k * 5) % n]!, 1), y + (y < -0.5 ? (random() - 0.5) * 0.5 : 0)));
  const levels = [ring(-4.2, 11.0, 0), ring(-2.9, 10.3, 1), ring(-2.2, 9.5, 2), ring(-1.0, 9.3, 3), ring(-0.75, 8.8, 4), ring(-0.05, 8.7, 5)];
  const stone: Paint = (q, m) => (m.y > 0.55 ? STONE.rock : (Math.floor(q.x * 0.7 + 50) + Math.floor(q.z * 0.6 + 50)) % 2 ? STONE.rockLo : 0x9288a8);
  const body = tag(skin(levels.map((r) => [...r]), stone, 'none'), Surface.rock);
  const rim = levels.at(-1)!;
  const [pos, col] = [[] as number[], [] as number[]];
  const g = new Color(p.grassLight);
  rim.forEach((a, i) => {
    const b = rim[(i + 1) % n]!;
    for (const q of [new Vector3(0, -0.05, 0), b, a]) pos.push(q.x, q.y, q.z), col.push(g.r, g.g, g.b);
  });
  const out = [body, tag(painted(pos, col), Surface.grass)];
  // A paved ring to walk round the hall on.
  const paved = 14;
  for (let i = 0; i < paved; i++) {
    const [a, b] = [(i / paved) * 360, ((i + 1) / paved) * 360];
    out.push(tag(face([polar(a, 5, 0.05), polar(b, 5, 0.05), polar(b, 7.7, 0.05), polar(a, 7.7, 0.05)], new Vector3(0, 50, 0), i % 2 ? 0xd7dde1 : 0xc4ccd3), Surface.paving));
  }
  for (const [a, r, s] of [[20, 10.6, 1.7], [48, 11.6, 1.0], [84, 10.9, 1.9], [112, 11.9, 1.1], [150, 10.8, 1.6], [196, 10.6, 1.2]] as const) {
    const q = polar(a, r, -3.1);
    const rings = [[1.1, -1], [1, 0.1], [0.72, 0.75], [0.3, 1.05]].map(([m, y]) => Array.from({ length: 6 }, (_, i) => new Vector3(q.x + Math.cos(i * 1.047 + a) * s * m! * (0.85 + random() * 0.3), q.y + y! * s, q.z + Math.sin(i * 1.047 + a) * s * m! * (0.85 + random() * 0.3))));
    out.push(tag(skin(rings, (_, m) => (m.y > 0.4 ? STONE.rock : STONE.rockLo), 'last'), Surface.rock));
  }
  return out;
}

// ------------------------------------------------------------------ the dragon

const START = -118;
/** The coil from the wall by the door (0) to her shoulders (1): bearing, height, thickness, distance from the axis. */
const SWEEP = BACK - 360 * 3 - START;
const coilA = (s: number): number => START + SWEEP * s;
const coilY = (s: number): number => 0.62 + 17.6 * s + 4.6 * s * s;
const coilR = (s: number): number => 0.52 + 0.5 * smooth(0, 0.42, s) + 0.36 * smooth(0.45, 0.68, s) - 0.14 * smooth(0.7, 0.8, s) + 0.32 * smooth(0.84, 0.98, s);
function coilOut(s: number): number {
  const y = coilY(s);
  const r = coilR(s);
  return (wallR(y - r * 0.2) + wallR(y + r * 0.8)) / 2 + r * (y > H.eaves - 0.6 && y < H.shaft ? 0.95 : 0.78);
}
const coil = (s: number): Vector3 => polar(coilA(s), coilOut(s), coilY(s));

/** A point by her shoulders: `r` out along her back's bearing, `l` to her side, at height `y`. */
const by = (r: number, l: number, y: number): Vector3 => polar(BACK, r, y).addScaledVector(new Vector3(-Math.sin(BACK * DEG), 0, Math.cos(BACK * DEG)), l);
const xyz = (v: Vector3): P3 => [v.x, v.y, v.z];

/** Scales: red in two tones on her sides, darker along the spine, gold plates below. */
const scales = (i: number, j: number, n: Vector3): number => (n.y < -0.42 ? (i % 2 ? CREST.hi : CREST.lo) : n.y > 0.8 ? RED.lo : (i + (j >> 1)) % 2 ? RED.hi : RED.mid);

/** Her neck from the shoulders up and over the lookout to where the head turns. */
const NECK: readonly (readonly [number, number, number, number])[] = [[6.8, 0, 25.2, 1.85], [7.5, -1.8, 28.2, 1.74], [6.6, -2.5, 31.4, 1.56], [4.1, -1.2, 33.8, 1.38], [0.9, 0, 34.3, 1.22]];

function body(): { base: BufferGeometry[]; fine: BufferGeometry[] } {
  const base: BufferGeometry[] = [];
  const fine: BufferGeometry[] = [];
  // Tail on the ground round the lagoon side of the paved end, then the coil.
  const tail: readonly (readonly [number, number, number, number])[] = [[-3.7, 0.12, -14.0, 0.06], [-4.9, 0.2, -12.9, 0.2], [-5.9, 0.26, -11.2, 0.3], [-6.1, 0.34, -9.3, 0.4], [-5.2, 0.46, -7.6, 0.48]];
  const n = 48;
  const path = [...tail.map(([x, y, z]) => new Vector3(x, y, z)), ...Array.from({ length: n + 1 }, (_, i) => coil(i / n)), ...NECK.map(([r, l, y]) => by(r, l, y))];
  const radii = [...tail.map((q) => q[3]), ...Array.from({ length: n + 1 }, (_, i) => coilR(i / n)), ...NECK.map((q) => q[3])];
  const shoulders = tail.length + n;
  base.push(...as(Surface.rock, tube(path, radii, 9, (i, j, m) => {
    if (i < shoulders) return scales(i, j, m);
    const front = m.dot(polar(BACK, -1, 0).normalize());
    return front > 0.45 || m.y < -0.6 ? (i % 2 ? RED.gold : CREST.lo) : m.y > 0.8 || front < -0.75 ? RED.lo : (i + (j >> 1)) % 2 ? RED.hi : RED.mid;
  })));
  // The spade at the tail's end.
  base.push(plate([[-4.0, 0.16, -13.8], [-4.3, 0.75, -14.9], [-2.6, 0.5, -15.9], [-2.9, 0.12, -14.2]], 0.2, RED.web));

  // The stair: a stone step across her back every 0.9 m, a gold plate of her crest by every other one for a rail.
  const line = new CatmullRomCurve3(path.slice(tail.length - 1, shoulders + 1));
  line.arcLengthDivisions = 600;
  const length = line.getLength();
  const steps = Math.floor((length - 5) / 0.95);
  for (let k = 0; k < steps; k++) {
    const u = (1.2 + k * 0.95) / length;
    const [c, d] = [line.getPointAt(u), line.getTangentAt(u)];
    const s = Math.max(0, (line.getUtoTmapping(u, 0) * (n + 1) - 1) / n);
    const r = coilR(s);
    const f = new Vector3(d.x, 0, d.z).normalize();
    const o = new Vector3(-f.z, 0, f.x);
    if (o.dot(c) < 0) o.negate();
    const y = c.y + r * 0.93;
    const at = (a: number, b: number, h: number): Vector3 => c.clone().setY(y + h).addScaledVector(f, a).addScaledVector(o, b);
    const w = Math.min(0.92, 0.4 + r * 0.45);
    fine.push(...as(Surface.rock, skin([[at(-0.36, -w, -0.16), at(0.36, -w, -0.16), at(0.36, w * 0.8, -0.16), at(-0.36, w * 0.8, -0.16)], [at(-0.36, -w, 0.14), at(0.36, -w, 0.14), at(0.36, w * 0.8, 0.14), at(-0.36, w * 0.8, 0.14)]], k % 2 ? STONE.trim : 0xe6d3b0, 'last')));
    if (k % 2) continue;
    const h = 0.75 + r * 0.45;
    const [q0, q1, q2] = [at(-0.62, r * 0.78, -r * 0.35), at(0.62, r * 0.78, -r * 0.35), at(-0.42, r * 0.9 + 0.28, h - r * 0.2)];
    base.push(plate([xyz(q0), xyz(q1), xyz(q2)], 0.24, k % 4 ? CREST.hi : CREST.lo));
  }
  // The crest up her neck.
  const nape = new CatmullRomCurve3(path.slice(shoulders - 1));
  for (let k = 0; k < 8; k++) {
    const t = 0.2 + k * 0.1;
    const [c, d] = [nape.getPoint(t), nape.getTangent(t)];
    const up = d.clone().cross(new Vector3(-Math.sin(BACK * DEG), 0, Math.cos(BACK * DEG))).normalize();
    if (up.dot(polar(BACK, 1, 0.6)) < 0) up.negate();
    const r = 1.8 - k * 0.075;
    base.push(plate([xyz(c.clone().addScaledVector(d, -0.75).addScaledVector(up, r * 0.75)), xyz(c.clone().addScaledVector(d, 0.6).addScaledVector(up, r * 0.75)), xyz(c.clone().addScaledVector(d, -0.75).addScaledVector(up, r + 1.0 - k * 0.05))], 0.28, k % 2 ? CREST.hi : CREST.lo));
  }
  return { base, fine };
}

/** Claws at the end of a limb: three, from `q` along `dir`, spread to the side. */
function claws(q: Vector3, dir: Vector3, down: Vector3, size: number): BufferGeometry[] {
  const side = dir.clone().cross(down).normalize();
  return [-1, 0, 1].flatMap((k) => {
    const a = q.clone().addScaledVector(side, k * size * 0.75);
    const b = a.clone().addScaledVector(dir, size * 1.15).addScaledVector(side, k * size * 0.25);
    const c = b.clone().addScaledVector(down, size * 1.2).addScaledVector(dir, size * 0.1);
    return [limb([[...xyz(a), size * 0.5], [...xyz(b), size * 0.44]], RED.mid, 5), limb([[...xyz(b), size * 0.42], [...xyz(b.clone().lerp(c, 0.5).addScaledVector(dir, size * 0.2)), size * 0.26], [...xyz(c), 0.03]], RED.horn, 5)];
  });
}

/** What holds her on: the forelegs over the lookout's rail, a hind leg braced on the shaft. */
function legs(): BufferGeometry[] {
  const out: BufferGeometry[] = [];
  const muscle: Paint = (q, n) => (n.y < -0.45 ? RED.goldLo : (Math.floor(q.y * 1.4) + Math.floor(q.x + q.z + 40)) % 2 ? RED.hi : RED.mid);
  for (const s of [-1, 1]) {
    const [a, b, c, d] = [by(6.2, s * 0.9, 24.4), by(6.3, s * 3.4, 25.7), by(4.0, s * 4.9, 25.3), by(2.1, s * 4.95, 24.0)];
    out.push(...as(Surface.rock, limb([[...xyz(a), 1.15], [...xyz(b), 0.88], [...xyz(c), 0.6], [...xyz(d), 0.52]], muscle, 7)));
    out.push(...claws(d, by(0.6, s * 1.1, 0).sub(by(0.9, s * 0.4, 0)).normalize(), new Vector3(0, -1, 0), 0.62));
    const spur = b.clone();
    out.push(plate([xyz(spur.clone().add(by(0.2, s * 0.1, -0.4))), xyz(spur.clone().add(by(0.9, s * 0.4, 1.5))), xyz(spur.clone().add(by(-0.5, s * 0.8, 0.3)))], 0.24, RED.gold));
  }
  // The hind leg, on the side the walk sees.
  const s = 0.655;
  const c = coil(s);
  const o = polar(coilA(s), 1, 0).setY(0);
  const f = coil(s + 0.01).sub(c).setY(0).normalize();
  const at = (a: number, b: number, y: number): Vector3 => c.clone().addScaledVector(f, a).addScaledVector(o, b).add(new Vector3(0, y, 0));
  const [hip, knee, heel, foot] = [at(-0.2, 0.75, 0.1), at(1.5, 1.5, -1.5), at(-0.6, 0.55, -3.1), at(0.15, 0.0, -4.0)];
  out.push(...as(Surface.rock, limb([[...xyz(at(-1.6, 0.35, 0.5)), 0.7], [...xyz(hip), 1.42], [...xyz(knee), 0.95], [...xyz(knee.clone().lerp(heel, 0.5)), 0.66], [...xyz(heel), 0.46], [...xyz(foot), 0.5]], muscle, 8)));
  out.push(...claws(foot, new Vector3(0, -1, 0).addScaledVector(f, 0.35).normalize(), o.clone().negate(), 0.6));
  out.push(plate([xyz(knee.clone().addScaledVector(o, 0.4).add(new Vector3(0, 0.7, 0))), xyz(knee.clone().addScaledVector(f, 1.6).addScaledVector(o, 0.7).add(new Vector3(0, 0.5, 0))), xyz(knee.clone().addScaledVector(f, 0.3).addScaledVector(o, 0.4).add(new Vector3(0, -0.6, 0)))], 0.26, RED.gold));
  return out;
}

/** One raised wing: arm, four fingers, skin hung in scallops between them, a thumb claw at the wrist. */
function wing(s: number): BufferGeometry[] {
  const w = (l: number, y: number, r: number): Vector3 => by(r, s * l, y);
  const [root, elbow, wrist] = [w(1.0, 25.0, 6.9), w(4.2, 27.6, 8.2), w(7.5, 30.2, 8.3)];
  const tips = [w(18.2, 32.8, 9.6), w(19.0, 27.0, 9.4), w(15.4, 21.8, 8.8), w(9.6, 19.0, 8.0)];
  const hem = w(2.2, 20.6, 7.2);
  const out: BufferGeometry[] = [];
  out.push(...as(Surface.rock, limb([[...xyz(root), 0.95], [...xyz(elbow), 0.62], [...xyz(wrist), 0.46]], (_, n) => (n.y > 0 ? RED.hi : RED.mid), 7)));
  out.push(limb([[...xyz(wrist), 0.34], [...xyz(w(7.3, 31.8, 8.0)), 0.2], [...xyz(w(6.4, 32.7, 7.6)), 0.03]], RED.horn, 5));
  // Bones bow outwards: a point halfway along each.
  const mids = tips.map((q, k) => wrist.clone().lerp(q, 0.5).add(w(0, 0.9 - k * 0.25, 0.75).sub(w(0, 0, 0))));
  tips.forEach((q, k) => out.push(limb([[...xyz(wrist), 0.33], [...xyz(mids[k]!), 0.24], [...xyz(q), 0.05]], k ? RED.mid : RED.hi, 5)));
  const web = (a: Vector3, b: Vector3, c: Vector3, colour: number): void => void out.push(plate([xyz(a), xyz(b), xyz(c)], 0.1, colour));
  for (let k = 0; k + 1 < tips.length; k++) {
    const [m, o, q, r] = [mids[k]!, mids[k + 1]!, tips[k]!, tips[k + 1]!];
    const dip = q.clone().lerp(r, 0.5).lerp(wrist, 0.24).add(by(0.5, 0, 0));
    const fold = m.clone().lerp(o, 0.5).add(by(0.45, 0, 0));
    web(wrist, m, fold, RED.web), web(wrist, fold, o, RED.webLo), web(m, q, dip, RED.web), web(m, dip, fold, 0xe98830), web(fold, dip, o, RED.webLo), web(o, dip, r, 0xe07a2c);
  }
  const [last, tip] = [mids[3]!, tips[3]!];
  const dip = tip.clone().lerp(hem, 0.5).lerp(elbow, 0.2);
  web(wrist, last, elbow, RED.web), web(elbow, last, dip, 0xe98830), web(last, tip, dip, RED.webLo), web(elbow, dip, hem, RED.web), web(elbow, hem, root, RED.webLo);
  return out;
}

// ------------------------------------------------------------------ the head

/** The head's size, how it tips, and the lamp between its jaws in its own frame. */
export const HEAD = { size: 1.72, tip: 0.13 } as const;
export const LAMP = { y: -0.3, z: 2.2, r: 0.8 } as const;

/** Her head, awake, jaws closed on the lamp, looking along +z round where the neck ends. */
export function dragonHead(): BufferGeometry[] {
  const top: Paint = (q, n) => (n.y < -0.6 ? RED.mouth : n.y > 0.55 ? (Math.floor(q.z * 1.6 + 20) % 2 ? RED.hi : 0xf06a4a) : Math.floor(q.z * 1.6 + 20) % 2 ? RED.mid : RED.hi);
  const out: BufferGeometry[] = [
    ...as(Surface.rock, loft([{ z: -1.9, y: 0.1, w: 0.62, h: 0.62 }, { z: -1.15, y: 0.42, w: 1.12, h: 0.95 }, { z: -0.1, y: 0.62, w: 1.22, h: 0.82 }, { z: 0.85, y: 0.72, w: 0.86, h: 0.52 }, { z: 2.3, y: 0.86, w: 0.66, h: 0.36 }, { z: 3.15, y: 0.96, w: 0.72, h: 0.42 }, { z: 3.62, y: 0.9, w: 0.44, h: 0.24 }], top)),
    ...as(Surface.rock, loft([{ z: -1.25, y: -0.3, w: 0.86, h: 0.46 }, { z: 0.1, y: -0.82, w: 0.86, h: 0.32 }, { z: 1.7, y: -1.42, w: 0.6, h: 0.22 }, { z: 2.75, y: -1.66, w: 0.56, h: 0.26 }, { z: 3.15, y: -1.62, w: 0.32, h: 0.16 }], (_, n) => (n.y > 0.6 ? RED.mouth : n.y < -0.3 ? RED.goldLo : RED.gold))),
  ];
  for (const s of [-1, 1]) {
    // Horns, ringed; a smaller pair under them.
    const horn = [[0.62, 1.2, -0.75, 0.38], [0.98, 1.85, -1.75, 0.32], [1.32, 2.6, -2.7, 0.25], [1.42, 3.45, -3.3, 0.15], [1.2, 4.2, -3.5, 0.03]] as const;
    for (let k = 0; k + 1 < horn.length; k++) out.push(limb([horn[k]!, horn[k + 1]!].map(([x, y, z, r]) => [s * x, y, z, r] as const), k % 2 ? RED.hornLo : RED.horn, 6));
    out.push(limb([[s * 1.05, 0.55, -1.0, 0.24], [s * 1.75, 0.75, -2.0, 0.17], [s * 2.05, 1.25, -2.8, 0.03]], RED.hornLo, 5));
    // The frill behind the cheek: three spines with skin between.
    const [hinge, a, b, c]: P3[] = [[s * 0.95, 0.1, -0.6], [s * 2.1, 1.75, -1.5], [s * 2.55, 0.3, -1.9], [s * 1.9, -1.0, -1.6]];
    out.push(plate([hinge!, a!, b!], 0.12, RED.web), plate([hinge!, b!, c!], 0.12, RED.webLo));
    for (const q of [a!, b!, c!]) out.push(limb([[...hinge!, 0.16], [...q, 0.03]], RED.mid, 4));
    // Brow, nostril, cheek ridge.
    out.push(plate([[s * 0.36, 1.32, 1.35], [s * 1.02, 1.42, 1.0], [s * 1.42, 1.75, -0.35], [s * 0.7, 1.58, -0.55]], 0.26, RED.lo));
    out.push(block(0.26, 0.2, 0.34, RED.ink, s * 0.4, 1.3, 3.12), plate([[s * 0.92, 0.55, 0.75], [s * 0.76, 0.78, 2.2], [s * 0.98, 0.95, 0.75]], 0.16, RED.hi));
    // Teeth: the four long ones hold the lamp.
    for (const [z, h, r] of [[3.12, 0.95, 0.19], [2.62, 0.4, 0.12], [1.3, 0.5, 0.14], [0.8, 0.34, 0.12]] as const) out.push(cone(r, h, 4, 0xffffff).rotateX(Math.PI).translate(s * 0.5, 0.62, z));
    for (const [z, h, r] of [[2.72, 0.85, 0.17], [1.15, 0.42, 0.12]] as const) out.push(cone(r, h, 4, 0xffffff, s * 0.46, z > 2 ? -1.45 : -1.05, z));
  }
  // Nose horn, chin spike, crest between the horns.
  out.push(cone(0.2, 0.75, 4, RED.horn).rotateX(-0.35).translate(0, 1.32, 2.95), cone(0.2, 0.7, 4, RED.gold).rotateX(Math.PI - 0.5).translate(0, -1.85, 2.7));
  for (const [z, h] of [[0.6, 0.55], [-0.3, 0.8], [-1.15, 0.95]] as const) out.push(plate([[0, 1.15, z + 0.35], [0, 1.2, z - 0.45], [0, 1.45 + h, z - 0.7]], 0.2, RED.gold));
  // The lamp's brass cradle.
  for (const a of [0, Math.PI / 2]) out.push(...ringBand(LAMP.r + 0.05, 0.12, a).map((g) => g.translate(0, LAMP.y, LAMP.z)));
  return out.map((g) => g.scale(HEAD.size, HEAD.size, HEAD.size));
}
/** A thin brass hoop round +y, tipped by `a` about z. */
function ringBand(r: number, w: number, a: number): BufferGeometry[] {
  const n = 12;
  return Array.from({ length: n }, (_, i) => {
    const [p, q] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2];
    return limb([[Math.cos(p) * r, 0, Math.sin(p) * r, w / 2], [Math.cos(q) * r, 0, Math.sin(q) * r, w / 2]], BRASS, 3).rotateZ(a);
  });
}
/** What always shines on her: the lamp and her eyes. */
export function headGlow(): { lamp: BufferGeometry; eyes: BufferGeometry } {
  const eyes = [-1, 1].flatMap((s) => [plate([[s * 0.98, 1.2, 1.02], [s * 1.2, 1.3, 0.5], [s * 1.3, 1.22, 0.0], [s * 1.24, 0.82, 0.12], [s * 1.02, 0.78, 0.82]], 0.22, 0xffb71c)]);
  const slit = [-1, 1].map((s) => plate([[s * 1.2, 1.25, 0.58], [s * 1.26, 1.24, 0.46], [s * 1.23, 0.8, 0.44], [s * 1.17, 0.8, 0.56]], 0.24, 0x1b0f14));
  const k = HEAD.size;
  return { lamp: facet(new SphereGeometry(LAMP.r, 12, 8), 0xffdc8a, 0, LAMP.y, LAMP.z).scale(k, k, k), eyes: join([...eyes, ...slit]).scale(k, k, k) };
}

// ------------------------------------------------------------------ the arch's gems

/** `n` spots along the door's arch, from its left foot over the top to its right one: x, y and how it leans. */
export function archSpots(n: number): { x: number; y: number; turn: number }[] {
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
export const archZ = (x: number, d: number): number => -(Math.sqrt(Math.max(0, (HALL.r + d) ** 2 - x * x)));

/** The door's stone arch: one voussoir per run of its line, proud of the wall. */
function arch(): BufferGeometry[] {
  const spots = archSpots(19);
  return spots.flatMap(({ x, y, turn }, k) => {
    const g = block(0.74, 0.92, 0.6, k % 2 ? STONE.trim : 0xe9d6b2, 0, 0, 0).rotateZ(turn).translate(x, y, archZ(x, 0.12));
    return as(Surface.rock, g);
  });
}

/** The whole tower but its turning head: `base` always drawn, `fine` near only. */
export function greatLighthouse(p: LookPalette): { base: BufferGeometry; webs: BufferGeometry; fine: BufferGeometry; crag: BufferGeometry } {
  const [b, d] = [body(), deck()];
  const low = bakeAo(join([...hall(p), ...arch(), ...windows()]), 0, 3.2, 0.22);
  const high = join([...shaft(), ...d.base, ...b.base, ...legs(), ...wing(-1), ...wing(1)]);
  const webs = backlit(high);
  shadeUnder(high);
  return { base: join([low, high]), webs, fine: join([...b.fine, ...d.fine, ...hallBars()]), crag: bakeAo(join(crag(p)), -4.2, 3, 0.3) };
}

/** Under her body, the lookout and the wings the light is a step cooler. */
function shadeUnder(g: BufferGeometry): void {
  const [n, c] = [g.getAttribute('normal'), g.getAttribute('color') as BufferAttribute];
  for (let i = 0; i < n.count; i++) {
    const k = 1 - 0.16 * Math.max(0, -n.getY(i));
    c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * (k + 0.03));
  }
}


/** The wings' skin seen from the land: the sun stands behind it, so it lets the light through. */
function backlit(g: BufferGeometry): BufferGeometry {
  const [pos, n, col] = [g.getAttribute('position'), g.getAttribute('normal'), g.getAttribute('color')];
  const back = polar(BACK, 1, 0);
  const [p, c, a, b, e] = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  const [outPos, outCol] = [[] as number[], [] as number[]];
  const web = new Set([RED.web, RED.webLo, 0xe98830, 0xe07a2c].map((h) => new Color(h)).map((k) => `${k.r.toFixed(2)} ${k.g.toFixed(2)}`));
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i), b.fromBufferAttribute(pos, i + 1), e.fromBufferAttribute(pos, i + 2);
    if (n.getX(i) * back.x + n.getZ(i) * back.z < 0.35 || Math.min(a.y, b.y, e.y) < 19 || !web.has(`${col.getX(i).toFixed(2)} ${col.getY(i).toFixed(2)}`)) continue;
    for (const q of [a, b, e]) p.copy(q).addScaledVector(back, 0.03), c.set(col.getX(i), col.getY(i), col.getZ(i)).multiplyScalar(0.74 + 0.2 * ((q.y - 19) / 18)), outPos.push(p.x, p.y, p.z), outCol.push(c.x, c.y * 0.92, c.z * 0.7);
  }
  return painted(outPos, outCol);
}

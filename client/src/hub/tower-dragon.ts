import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, IcosahedronGeometry, Matrix4, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { cone, facet } from '../world/landmarks/shapes';
import { join, limb, loft, painted, plate, skin, tag, type Paint } from '../world/loft';
import { Surface, type SurfaceId } from '../world/surfaces';
import { RED, type P3 } from './dragon-look';
import { wallR } from './dragon-tower';

/**
 * The great dragon on her tower: her tail wound up the shaft, her chest over the egg's door, one hand on the hall and one on her lawn,
 * her head low over whoever comes. Her own frame: y up from the mound's top, +z to the plaza and the sea, +x to the right of one who
 * comes in. Modelled at rest, every vertex held by the bones of `BONE`; `dragon-rig.ts` moves them.
 */

type P4 = readonly [number, number, number, number];
const CREST = { hi: 0xffbc4a, lo: 0xff9f35 } as const;
const PLATE = { hi: 0xffc964, lo: 0xf7b552, lip: 0xb5602a } as const;
const WEB = [RED.web, RED.webLo, 0xe07a2a, 0xd86c26] as const;

export const BONE = { still: 0, chest: 1, neck: 2, head: 3, jaw: 4, armL: 5, armR: 6, handL: 7, handR: 8, tail: 9, lidL: 10, lidR: 11, eyeL: 12, eyeR: 13, wall: 14, egg: 15, cap: 16, shellL: 17, shellR: 18, shellB: 19, pup: 20, pupHead: 21, pupLidL: 22, pupLidR: 23, pupEyes: 24, pupWingL: 25, pupWingR: 26, pupTail: 27 } as const;
/** How strongly each bone holds a vertex; the rest of it holds still. */
type Hold = readonly (readonly [number, number])[];

/** The tower's axis on her mound (z). */
export const TOWER_Z = -4;

const DEG = Math.PI / 180;
const as = (s: SurfaceId, ...g: BufferGeometry[]): BufferGeometry[] => g.map((x) => tag(x, s));
const xyz = (v: Vector3): P3 => [v.x, v.y, v.z];
const V = (p: readonly number[]): Vector3 => new Vector3(p[0], p[1], p[2]);
const ease = (a: number, b: number, t: number): number => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
/** A point `r` off the tower's axis at bearing `deg` (90 = the plaza's side). */
const round = (deg: number, r: number, y: number): Vector3 => new Vector3(Math.cos(deg * DEG) * r, y, TOWER_Z + Math.sin(deg * DEG) * r);

/** Gives every vertex of `parts` the bones that hold it. */
export function held(parts: readonly BufferGeometry[], hold: (p: Vector3, t: number) => Hold): BufferGeometry {
  const g = join(parts.map((q) => (q.index ? q.toNonIndexed() : q)));
  const along = parts.flatMap((q) => (q.userData['t'] as number[] | undefined) ?? new Array<number>(q.getAttribute('position').count).fill(0));
  const [pos, n] = [g.getAttribute('position'), g.getAttribute('position').count];
  const [index, weight, p] = [new Uint8Array(n * 4), new Float32Array(n * 4), new Vector3()];
  for (let i = 0; i < n; i++) {
    const by = hold(p.fromBufferAttribute(pos, i), along[i]!);
    by.forEach(([b, w], k) => ((index[i * 4 + k] = b), (weight[i * 4 + k] = w)));
    weight[i * 4 + 3] = 1 - by.reduce((s, [, w]) => s + w, 0);
  }
  g.setAttribute('skinIndex', new BufferAttribute(index, 4));
  g.setAttribute('skinWeight', new BufferAttribute(weight, 4));
  return g;
}

/** A round body along `path` from ring `from` to `to`: `skinOf` paints ring `i`, side `j` with normal `n`; `userData.t` keeps each vertex' place along it (0..1). */
function tube(path: readonly Vector3[], radii: readonly number[], sides: number, from: number, to: number, skinOf: (i: number, j: number, n: Vector3, p: Vector3) => number): BufferGeometry {
  const [pos, col, along, k] = [[] as number[], [] as number[], [] as number[], new Color()];
  const side = new Vector3();
  const rings = path.map((c, i) => {
    const t = path[Math.min(path.length - 1, i + 1)]!.clone().sub(path[Math.max(0, i - 1)]!).normalize();
    if (!i) side.set(0, 1, 0).cross(t);
    side.addScaledVector(t, -side.dot(t)).normalize();
    const up = t.clone().cross(side);
    return Array.from({ length: sides }, (_, j) => {
      const a = ((j + 0.5 + (i % 2 ? 0.25 : -0.25)) / sides) * Math.PI * 2;
      return c.clone().addScaledVector(side, Math.cos(a) * radii[i]!).addScaledVector(up, Math.sin(a) * radii[i]!);
    });
  });
  const [n, e] = [new Vector3(), new Vector3()];
  const tri = (q: [Vector3, number][], mid: Vector3, i: number, j: number): void => {
    let [a, b, c] = q as [[Vector3, number], [Vector3, number], [Vector3, number]];
    n.subVectors(b[0], a[0]).cross(e.subVectors(c[0], a[0])).normalize();
    const m = a[0].clone().add(b[0]).add(c[0]).divideScalar(3);
    if (n.dot(e.copy(m).sub(mid)) < 0) [b, c] = [c, b], n.negate();
    // Nothing of what the stone hides.
    if ([a, b, c].every(([p]) => Math.hypot(p.x, p.z - TOWER_Z) < wallR(p.y) - 0.35)) return;
    k.set(skinOf(i, j, n, m));
    for (const [p, r] of [a, b, c]) pos.push(p.x, p.y, p.z), col.push(k.r, k.g, k.b), along.push(r / (path.length - 1));
  };
  for (let i = from; i < to; i++) {
    const mid = path[i]!.clone().add(path[i + 1]!).multiplyScalar(0.5);
    for (let j = 0; j < sides; j++) {
      const at = (r: number, s: number): [Vector3, number] => [rings[r]![s % sides]!, r];
      const [a, b, c, d] = [at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)];
      if (i % 2) tri([a, b, c], mid, i, j * 2), tri([a, c, d], mid, i, j * 2 + 1);
      else tri([a, b, d], mid, i, j * 2), tri([b, c, d], mid, i, j * 2 + 1);
    }
  }
  const g = tag(painted(pos, col), Surface.rock);
  g.userData['t'] = along;
  return g;
}

/** The end of her tail, swung off the stone, then wound down the shaft to her shoulders: bearing, height, radius. */
const TIP: readonly P4[] = [[9.6, 25.0, 1.4, 0.12], [7.6, 23.6, 2.4, 0.36], [4.6, 22.7, 2.6, 0.6]];
const COIL: readonly P3[] = [
  [-592, 21.9, 0.8], [-550, 21.1, 0.96], [-505, 20.3, 1.1], [-460, 19.5, 1.22], [-415, 18.7, 1.34], [-370, 17.9, 1.45], [-325, 17.0, 1.5], [-280, 16.0, 1.64], [-240, 15.0, 1.8], [-200, 13.8, 2.0], [-160, 12.6, 2.25], [-120, 11.6, 2.55],
  [-80, 11.0, 2.8], [-45, 10.7, 2.9], [-10, 10.5, 2.95], [26, 10.2, 2.95], [58, 9.9, 3.0],
];
/** Her neck: up out of the shoulders, over in an arch, down to the nape. */
const NECK: readonly P4[] = [[0.2, 10.6, 1.6, 2.7], [-0.9, 12.6, 1.9, 2.15], [-2.4, 14.2, 2.9, 1.8], [-4.1, 14.7, 4.4, 1.6], [-5.3, 13.8, 6.0, 1.48], [-5.6, 12.0, 7.2, 1.42], [-5.3, 10.3, 7.9, 1.4], [-5.0, 9.0, 8.3, 1.3]];
/** Her breast: its middle and half axes. */
const CHEST = { at: [0.2, 9.9, 2.1], r: [3.9, 3.2, 2.9] } as const;
/** Where her skull turns on the neck, how it is held, its size. */
export const HEAD = { at: [-5.0, 8.5, 9.0], pivot: [0, 0.2, -1.2], size: 1.9, pitch: 0.34, yaw: 0.2 } as const;
/** From her skull's own frame to hers. */
export const SKULL = new Matrix4().makeTranslation(...HEAD.at).multiply(new Matrix4().makeRotationY(HEAD.yaw)).multiply(new Matrix4().makeRotationX(HEAD.pitch)).scale(new Vector3(1, 1, 1).multiplyScalar(HEAD.size)).multiply(new Matrix4().makeTranslation(-HEAD.pivot[0], -HEAD.pivot[1], -HEAD.pivot[2]));
/** What the moving parts turn about: the neck's root, the wings' shoulders and wrists (x for the right one), where the tail leaves the stone. */
export const PIVOT = { neck: [-0.6, 12, 1.8], chest: CHEST.at, arm: [2.0, 12.2, 0.6], hand: [10.0, 19.4, -1.8], tail: [3.6, 22.3, 2.2] } as const;

const coilAt = ([a, y, r]: P3): Vector3 => round(a, (wallR(y - r * 0.4) + wallR(y + r * 0.6)) / 2 + r * 0.8, y);

const KEYS = [...TIP, ...COIL.map((q) => [...xyz(coilAt(q)), q[2]] as const), ...NECK];
const RINGS = 68;
const LINE = new CatmullRomCurve3(KEYS.map(V));
const LAST = KEYS.length - 1;
const SHOULDERS = (TIP.length + COIL.length) / LAST;
const radius = (t: number): number => { const i = Math.min(LAST - 1, Math.floor(t * LAST)); return KEYS[i]![3] + (KEYS[i + 1]![3] - KEYS[i]![3]) * ease(0, 1, t * LAST - i); };

/** Which way her back faces: off the stone and up on the shaft, back to the tower where the neck rises, up and ahead where it comes down. */
function spine(t: number): Vector3 {
  const [d, c] = [LINE.getTangent(t), LINE.getPoint(t)];
  const b = new Vector3(c.x, 0, c.z - TOWER_Z).normalize().setY(0.75);
  b.lerp(new Vector3(0.25, 0.9, -0.7), ease(SHOULDERS - 0.08, SHOULDERS + 0.02, t)).lerp(new Vector3(-0.1, 0.9, 0.9), ease(SHOULDERS + 0.1, SHOULDERS + 0.17, t));
  return b.addScaledVector(d, -b.dot(d)).normalize();
}

/** How the neck's skin follows: still at the shoulders, with the head at the nape. */
const neckHold = (t: number): Hold => { const [a, b] = [ease(SHOULDERS, SHOULDERS + 0.1, t), ease(SHOULDERS + 0.13, 0.99, t)]; return [[BONE.neck, a * (1 - b)], [BONE.head, a * b]]; };
const tailHold = (t: number): Hold => [[BONE.tail, 1 - ease(0, 3.2 / LAST, t)]];
const bodyHold = (t: number): Hold => (t > SHOULDERS ? neckHold(t) : tailHold(t));

/** Tail, flanks and neck as one skin, her gold crest from the tail to the nape, the scutes of her throat. */
function body(): BufferGeometry[] {
  const at = Array.from({ length: RINGS + 1 }, (_, i) => LINE.getPoint(i / RINGS));
  const out: BufferGeometry[] = [held([tube(at, at.map((_, i) => radius(i / RINGS)), 11, 0, RINGS, (i, j, q) => {
    const t = (i + 0.5) / RINGS;
    const back = q.dot(spine(t));
    if (t > SHOULDERS + 0.02 && back < -0.45) return i % 2 ? PLATE.lip : RED.goldLo;
    return t < SHOULDERS && q.y < -0.5 ? (i % 2 ? CREST.lo : RED.goldLo) : back > 0.86 ? RED.lo : (i + (j >> 1)) % 2 ? RED.hi : RED.mid;
  })], (_, t) => bodyHold(t))];
  const plates = 44;
  for (let k = 0; k < plates; k++) {
    const t = 0.03 + (k / plates) * 0.94;
    const [c, d, r, up] = [LINE.getPoint(t), LINE.getTangent(t), radius(t), spine(t)];
    const [h, w] = [0.45 + r * 0.55, 0.3 + r * 0.24];
    const foot = c.clone().addScaledVector(up, r * 0.88);
    const p = (a: number, y: number): P3 => xyz(foot.clone().addScaledVector(d, a).addScaledVector(up, y));
    out.push(held([plate([p(-w, 0), p(w, 0), p(w * -0.9, h + r * 0.1)], 0.16 + r * 0.05, k % 2 ? CREST.hi : CREST.lo)], () => bodyHold(t)));
  }
  // Scutes down her throat, each over the next.
  const scutes = 9;
  for (let k = 0; k < scutes; k++) {
    const t = SHOULDERS + 0.035 + (k / scutes) * (0.96 - SHOULDERS);
    const [c, d, r, up] = [LINE.getPoint(t), LINE.getTangent(t), radius(t), spine(t)];
    const over = d.clone().cross(up);
    const long = 1.1;
    const arc = (along: number, q: number): Vector3[] => [-0.95, -0.5, 0, 0.5, 0.95].map((a) => c.clone().addScaledVector(d, along).addScaledVector(up, -Math.cos(a) * q).addScaledVector(over, Math.sin(a) * q));
    out.push(held([scute(arc(long * 0.62, r + 0.02), arc(-long * 0.32, r + 0.28), arc(-long * 0.58, r + 0.06), k)], () => bodyHold(t)));
  }
  // The spade at the tail's end, off the stone.
  const [e, d] = [at[0]!, LINE.getTangent(0).negate()];
  const o = new Vector3(0, 1, 0).addScaledVector(d, -d.y).normalize();
  const s = (a: number, b: number): P3 => xyz(e.clone().addScaledVector(d, a).addScaledVector(o, b));
  out.push(held([plate([s(-0.5, 0), s(0.3, 1.25), s(3.0, 0), s(0.3, -1.25)], 0.34, RED.web)], () => [[BONE.tail, 1]]));
  return out;
}

/** One broad plate: from `hi`, under the one above, out to `mid`, then rolled in to its dark lip `lo`. */
function scute(hi: readonly Vector3[], mid: readonly Vector3[], lo: readonly Vector3[], k: number): BufferGeometry {
  const quad = (a: readonly Vector3[], b: readonly Vector3[], paint: number): BufferGeometry => {
    const in2 = (r: readonly Vector3[]): Vector3[] => r.map((q) => q.clone().addScaledVector(out, -0.05));
    const out = a[2]!.clone().sub(a[0]!.clone().add(a[4]!).multiplyScalar(0.5)).normalize();
    return skin([[...a, ...in2(a).reverse()], [...b, ...in2(b).reverse()]], paint, 'none');
  };
  return join([quad(hi, mid, k % 2 ? PLATE.hi : PLATE.lo), quad(mid, lo, PLATE.lip)]);
}

/** Her breast: a deep red keel, seven broad gold plates down its front. */
function breast(): BufferGeometry[] {
  const [c, [a, b, d]] = [V(CHEST.at), CHEST.r];
  const on = (az: number, el: number, k: number): Vector3 => new Vector3(Math.sin(az * DEG) * Math.cos(el * DEG) * a, Math.sin(el * DEG) * b, Math.cos(az * DEG) * Math.cos(el * DEG) * d).multiplyScalar(k).add(c);
  const ribs = tag(facet(new IcosahedronGeometry(1, 2), 0xffffff).scale(a, b, d).translate(...CHEST.at), Surface.rock);
  const [n, col, p, k] = [ribs.getAttribute('normal'), ribs.getAttribute('color'), ribs.getAttribute('position'), new Color()];
  for (let i = 0; i < n.count; i += 3) {
    const [x, y] = [p.getX(i) + p.getX(i + 1) + p.getX(i + 2), p.getY(i) + p.getY(i + 1) + p.getY(i + 2)];
    k.set(n.getY(i) < -0.55 ? RED.goldLo : (Math.floor(y * 0.37 + 40) + Math.floor(x * 0.3 + 40)) % 2 ? RED.hi : RED.mid);
    for (let j = 0; j < 3; j++) col.setXYZ(i + j, k.r, k.g, k.b);
  }
  const rows = 6;
  const out = [ribs];
  for (let r = 0; r < rows; r++) {
    const [el, half] = [66 - r * 21, [26, 38, 47, 50, 46, 34][r]!];
    // Each hangs to a point in the middle, a keel down her front.
    const row = (e: number, m: number): Vector3[] => [-1, -0.5, 0, 0.5, 1].map((s) => on(s * half, e - (1 - Math.abs(s)) * 13 + 6, m + (1 - Math.abs(s)) * 0.07));
    out.push(scute(row(el, 1.0), row(el - 17.5, 1.17), row(el - 24, 1.04), r));
  }
  return [held(out, () => [[BONE.chest, 1]])];
}

const muscle: Paint = (q, n) => (n.y < -0.5 ? RED.goldLo : (Math.floor(q.y * 1.1 + 20) + Math.floor((q.x + q.z) * 0.7 + 40)) % 2 ? RED.hi : RED.mid);

/** A foot on the hall's eaves at bearing `deg`: three toes over the edge, their claws in the wall below. */
function grip(deg: number, size: number): BufferGeometry[] {
  return [-1, 0, 1].flatMap((k) => {
    const a = deg + k * size * 10.5;
    const p = (r: number, y: number): P3 => xyz(round(a, r, y));
    return [
      limb([[...p(6.0, 7.35), size * 0.62], [...p(6.95, 7.2), size * 0.6], [...p(7.3, 6.45), size * 0.5]], k ? RED.hi : RED.mid, 6),
      limb([[...p(7.3, 6.55), size * 0.42], [...p(7.15, 5.6), size * 0.32], [...p(6.55, 4.75), size * 0.16], [...p(5.95, 4.35), 0.03]], RED.horn, 5),
    ];
  });
}

/** Where her left hand stands on the lawn. */
export const PAW = { x: -10.9, z: 4.4, r: 2.3 } as const;
/** The hand on the lawn: a broad palm, four toes spread to the plaza, claws in the grass. */
function paw(): BufferGeometry[] {
  const out = [limb([[PAW.x + 0.1, 1.9, PAW.z - 0.9, 0.95], [PAW.x, 0.75, PAW.z, 1.12, 0.75]], muscle, 8)];
  for (const [a, l] of [[-62, 1.5], [-22, 1.95], [14, 1.95], [52, 1.6]] as const) {
    const p = (d: number, y: number): P3 => [PAW.x + Math.sin(a * DEG) * d, y, PAW.z + Math.cos(a * DEG) * d];
    out.push(limb([[...p(0.5, 0.8), 0.58], [...p(l * 0.75, 0.85), 0.52], [...p(l, 0.5), 0.46]], a < 0 ? RED.hi : RED.mid, 6));
    out.push(limb([[...p(l + 0.05, 0.55), 0.36], [...p(l + 0.75, 0.5), 0.25], [...p(l + 1.3, 0.0), 0.04]], RED.horn, 5));
  }
  return out;
}

/** Shoulders clear of the breast, the right foreleg over the eaves by the door, the left one down to the lawn, hind legs on the hall's flanks. */
function legs(): BufferGeometry[] {
  const R = 50;
  const [hl, hr] = [188, -6];
  const foot = (deg: number): P3 => xyz(round(deg, 6.3, 7.4));
  const leg = (deg: number, back: number, y: number, r: number): BufferGeometry => limb([[...xyz(round(deg - back, 5.6, y)), r], [...xyz(round(deg - back * 0.4, 8.0, y + 0.3)), r * 1.02], [...xyz(round(deg + back * 0.5, 9.5, y - 1.1)), r * 0.66], [...xyz(round(deg + back * 0.2, 8.0, y - 2.4)), r * 0.42], [...foot(deg), r * 0.46]], muscle, 8);
  const parts = [
    ...as(Surface.rock,
      limb([[-1.4, 11.0, 1.0, 1.7], [-3.4, 11.5, 1.5, 2.05], [-5.6, 10.9, 1.5, 1.75], [-8.2, 9.5, 0.6, 1.25], [-9.6, 8.3, 0.3, 1.05], [-10.5, 5.6, 1.5, 0.88], [PAW.x, 2.9, PAW.z - 1.3, 0.78], [PAW.x + 0.05, 1.6, PAW.z - 0.7, 0.95]], muscle, 9),
      limb([[1.4, 11.0, 1.4, 1.7], [3.5, 11.4, 2.4, 2.05], [5.6, 10.9, 3.2, 1.75], [7.3, 9.7, 4.0, 1.2], [6.1, 8.5, 2.8, 0.98], [...foot(R), 0.95]], muscle, 9),
      leg(hl, -14, 11.4, 2.2), leg(hr, 14, 10.6, 2.4), ...paw()),
    ...grip(R, 1.0), ...grip(hl, 0.9), ...grip(hr, 0.9),
    // Spurs at the elbows and plates over the shoulders.
    plate([[6.6, 10.6, 3.2], [7.6, 10.2, 4.2], [8.6, 11.9, 2.4]], 0.3, CREST.hi), plate([[-8.6, 10.2, 1.1], [-9.9, 8.9, 0.7], [-10.6, 11.0, -0.9]], 0.3, CREST.hi),
  ];
  for (const [x, z, k] of [[3.4, 2.3, 0], [4.9, 2.9, 1], [-3.4, 1.4, 0], [-4.9, 1.5, 1]] as const) parts.push(plate([[x - 0.7, 13.1 - k * 0.5, z + 0.5], [x + 0.7, 13.0 - k * 0.6, z + 0.5], [x + Math.sign(x) * 0.9, 14.5 - k * 0.5, z - 0.7]], 0.3, k ? CREST.lo : CREST.hi));
  return [held(parts, () => [])];
}

/** One wing spread wide: arm, four fingers, skin hung in scallops between them, a thumb claw at the wrist. */
function wing(s: number): BufferGeometry {
  const w = (x: number, y: number, z: number): Vector3 => new Vector3(s * x, y, z);
  const [root, elbow, wrist] = [w(2.0, 12.2, 0.6), w(5.6, 15.6, -1.4), w(10.0, 19.4, -1.8)];
  const tips = [w(20.4, 21.0, -3.2), w(21.4, 14.4, -2.6), w(17.8, 8.8, -2.0), w(12.0, 6.8, -1.8)];
  const hem = w(5.4, 11.0, -2.2);
  const out: BufferGeometry[] = as(Surface.rock, limb([[...xyz(root), 1.45], [...xyz(elbow), 0.95], [...xyz(wrist), 0.62]], (_, n) => (n.y > 0 ? RED.hi : RED.mid), 7));
  out.push(limb([[...xyz(wrist), 0.5], [...xyz(w(9.8, 21.2, -1.2)), 0.32], [...xyz(w(8.8, 22.6, -0.6)), 0.03]], RED.horn, 5));
  const mids = tips.map((q, k) => wrist.clone().lerp(q, 0.5).add(w(0.3, 1.3 - k * 0.3, 0.9)));
  tips.forEach((q, k) => out.push(limb([[...xyz(wrist), 0.46], [...xyz(mids[k]!), 0.34], [...xyz(q), 0.05]], k ? RED.mid : RED.hi, 6)));
  const web = (a: Vector3, b: Vector3, c: Vector3, k: number): void => void out.push(plate([xyz(a), xyz(b), xyz(c)], 0.12, WEB[k]!));
  for (let k = 0; k + 1 < tips.length; k++) {
    const [m, o, q, r] = [mids[k]!, mids[k + 1]!, tips[k]!, tips[k + 1]!];
    const dip = q.clone().lerp(r, 0.5).lerp(wrist, 0.26);
    const fold = m.clone().lerp(o, 0.5).add(w(0, 0, -0.7));
    web(wrist, m, fold, 0), web(wrist, fold, o, 1), web(m, q, dip, 0), web(m, dip, fold, 2), web(fold, dip, o, 1), web(o, dip, r, 3);
  }
  const [last, tip] = [mids.at(-1)!, tips.at(-1)!];
  const dip = tip.clone().lerp(hem, 0.5).lerp(elbow, 0.24);
  web(wrist, last, elbow, 0), web(elbow, last, dip, 2), web(last, tip, dip, 1), web(elbow, dip, hem, 0), web(elbow, hem, root, 1);
  const [arm, hand] = s < 0 ? [BONE.armL, BONE.handL] : [BONE.armR, BONE.handR];
  return held(out, (p) => {
    const [a, h] = [ease(2.5, 5.5, Math.abs(p.x)), ease(8, 12, Math.abs(p.x))];
    return [[arm, a * (1 - h)], [hand, a * h]];
  });
}

/** How far her jaw hangs open at rest (rad), and where it hinges (her skull's frame). */
export const JAW = { open: 0.56, y: -0.12, z: -0.5 } as const;
const jawed = (g: BufferGeometry): BufferGeometry => hung(g.translate(0, -JAW.y, -JAW.z).rotateX(JAW.open).translate(0, JAW.y, JAW.z), () => true);
/** Marks the vertices of `g` that go with the jaw. */
function hung(g: BufferGeometry, low: (y: number) => boolean): BufferGeometry {
  const p = g.getAttribute('position');
  g.userData['t'] = Array.from({ length: p.count }, (_, i) => (low(p.getY(i)) ? 1 : 0));
  return g;
}
/** From her skull's frame, held by her head, or by her jaw where `hung`. */
const inHead = (parts: readonly BufferGeometry[]): BufferGeometry => held(parts, (_, t) => [[t ? BONE.jaw : BONE.head, 1]]).applyMatrix4(SKULL);
/** The lids when shut, and the line under the brow they come down from: a point on it, the way along it and the way up (her right eye). */
export const LID = [[0.66, 0.74, 1.47], [1.02, 0.58, 1.02], [1.56, 0.98, 0.34], [1.2, 1.3, 0.92], [0.78, 1.12, 1.42]] as const;
export const LID_LINE = { at: [1.12, 1.22, 0.96], along: [0.58, 0.16, -0.8], up: [0.1, 0.98, 0.17] } as const;
export const EYE = [[0.72, 0.8, 1.4], [1.02, 0.66, 1.02], [1.5, 1.02, 0.4], [1.12, 1.16, 0.96]] as const;
const FIRE = [0xfff0b0, 0xffc04a, 0xff7a22, 0xc23a18, 0x6e1f26] as const;

/** Her head, jaws open, eyes narrow under the brow: `solid` in the day's light, `lights` shine. */
function skull(): { readonly solid: BufferGeometry[]; readonly lights: BufferGeometry[] } {
  const top: Paint = (q, n) => (n.y < -0.6 ? RED.mouth : n.y > 0.55 ? (Math.floor(q.z * 1.6 + 20) % 2 ? RED.mid : RED.lo) : Math.floor(q.z * 1.6 + 20) % 2 ? RED.mid : RED.hi);
  const out: BufferGeometry[] = [
    ...as(Surface.rock, loft([{ z: -1.9, y: 0.1, w: 0.72, h: 0.72 }, { z: -1.1, y: 0.45, w: 1.2, h: 0.98 }, { z: -0.2, y: 0.6, w: 1.36, h: 0.86 }, { z: 0.4, y: 0.58, w: 1.3, h: 0.74 }, { z: 1.25, y: 0.48, w: 0.76, h: 0.5 }, { z: 2.3, y: 0.44, w: 0.62, h: 0.4 }, { z: 3.1, y: 0.54, w: 0.72, h: 0.48 }, { z: 3.62, y: 0.42, w: 0.48, h: 0.3 }], top)),
    ...as(Surface.rock, jawed(loft([{ z: -0.8, y: -0.3, w: 0.98, h: 0.52 }, { z: 0.4, y: -0.42, w: 1.0, h: 0.36 }, { z: 1.7, y: -0.4, w: 0.68, h: 0.26 }, { z: 2.8, y: -0.34, w: 0.62, h: 0.3 }, { z: 3.3, y: -0.26, w: 0.38, h: 0.2 }], (_, n) => (n.y > 0.6 ? RED.mouth : n.y < -0.3 ? RED.goldLo : RED.gold)))),
  ];
  const drop = (x: number, y: number, z: number): P3 => { const [a, b] = [y - JAW.y, z - JAW.z]; return [x, JAW.y + a * Math.cos(JAW.open) - b * Math.sin(JAW.open), JAW.z + a * Math.sin(JAW.open) + b * Math.cos(JAW.open)]; };
  for (const s of [-1, 1]) {
    // Horns swept back, a smaller pair under them, spikes at the jaw's corner.
    const horn = [[0.72, 1.2, -0.6, 0.44], [1.2, 1.95, -1.5, 0.38], [1.8, 2.25, -2.6, 0.3], [2.25, 2.1, -3.8, 0.19], [2.3, 2.3, -5.0, 0.03]] as const;
    for (let k = 0; k + 1 < horn.length; k++) out.push(limb([horn[k]!, horn[k + 1]!].map(([x, y, z, r]) => [s * x, y, z, r] as const), k % 2 ? RED.hornLo : RED.horn, 6));
    out.push(limb([[s * 1.2, 0.7, -0.9, 0.3], [s * 2.0, 0.95, -1.8, 0.21], [s * 2.6, 1.5, -2.9, 0.03]], RED.hornLo, 5));
    out.push(limb([[s * 0.95, -0.55, -0.7, 0.26], [s * 1.6, -1.15, -1.3, 0.16], [s * 2.0, -1.5, -2.1, 0.03]], RED.hornLo, 5));
    // The frill, flared.
    const f: P3[] = [[s * 2.3, 1.7, -1.7], [s * 3.0, 0.6, -1.9], [s * 2.7, -0.6, -1.8], [s * 1.7, -1.4, -1.5]];
    const hinge: P3 = [s * 1.0, 0.05, -0.7];
    for (let k = 0; k < 3; k++) out.push(plate([hinge, f[k]!, V(f[k]!).lerp(V(f[k + 1]!), 0.5).lerp(V(hinge), 0.22).toArray() as unknown as P3], 0.12, RED.web), plate([hinge, V(f[k]!).lerp(V(f[k + 1]!), 0.5).lerp(V(hinge), 0.22).toArray() as unknown as P3, f[k + 1]!], 0.12, RED.webLo));
    for (const q of f) out.push(limb([[...hinge, 0.18], [...q, 0.03]], RED.mid, 4));
    // The brow: a heavy ridge, low at the snout, high at the temple.
    out.push(limb([[s * 0.3, 0.98, 1.75, 0.14], [s * 0.72, 1.14, 1.4, 0.28], [s * 1.2, 1.38, 0.9, 0.33], [s * 1.56, 1.6, 0.25, 0.27], [s * 1.85, 1.95, -0.6, 0.03]], RED.lo, 6));
    // The dark socket.
    out.push(plate(EYE.map(([x, y, z], k) => [s * (x + [-0.12, 0, 0.12, 0][k]!), y + [0, -0.16, 0, 0.2][k]!, z + [0.06, 0, -0.1, 0][k]!] as const), 0.2, RED.ink));
    // Nostrils, the lip drawn up over the fangs, the cheek's skin between the jaws.
    out.push(limb([[s * 0.34, 0.86, 2.6, 0.08], [s * 0.42, 0.94, 3.1, 0.16], [s * 0.42, 0.74, 3.56, 0.08]], RED.mid, 6), limb([[s * 0.4, 0.86, 3.36, 0.11], [s * 0.46, 0.7, 3.62, 0.07]], RED.ink, 5));
    out.push(hung(plate([[s * 1.18, 0.1, 0.5], [s * 1.2, 0.2, -0.5], drop(s * 0.98, -0.2, -0.2), drop(s * 0.98, -0.2, 0.75)], 0.14, RED.lo), (y) => y < -0.15));
    for (const [z, x, h, r] of [[3.2, 0.52, 1.05, 0.17], [2.75, 0.62, 0.5, 0.12], [2.3, 0.56, 0.4, 0.11], [1.85, 0.6, 0.5, 0.12], [1.4, 0.68, 0.4, 0.11], [0.95, 0.86, 0.34, 0.1]] as const) out.push(cone(r, h, 4, 0xffffff).rotateX(Math.PI).translate(s * x, 0.2, z));
    out.push(cone(0.1, 0.34, 4, 0xffffff).rotateX(Math.PI).translate(s * 0.18, 0.2, 3.5));
    for (const [z, x, h, r] of [[2.98, 0.42, 0.95, 0.16], [2.5, 0.54, 0.42, 0.11], [2.05, 0.56, 0.46, 0.12], [1.6, 0.62, 0.38, 0.11], [1.15, 0.74, 0.32, 0.1]] as const) out.push(jawed(cone(r, h, 4, 0xffffff, s * x, -0.16, z)));
  }
  // Horn on the snout, chin spike, crest between the horns.
  out.push(cone(0.2, 0.8, 4, RED.horn).rotateX(-0.4).translate(0, 0.9, 2.85), jawed(cone(0.2, 0.8, 4, CREST.hi).rotateX(Math.PI - 0.5).translate(0, -0.55, 2.9)));
  for (const [z, h] of [[0.7, 0.35], [-0.2, 0.7], [-1.1, 1.0]] as const) out.push(plate([[0, 1.15, z + 0.4], [0, 1.25, z - 0.5], [0, 1.45 + h, z - 0.9]], 0.22, CREST.hi));

  // The fire deep in her throat, its glow along the palate and the tongue.
  const fire: BufferGeometry[] = [];
  const glow = (row: (z: number) => readonly [P3, P3], low = false): void => {
    const zs = [-0.3, 0.5, 1.2, 2.0, 2.9];
    const [pos, col] = [[] as number[], [] as number[]];
    for (let i = 0; i + 1 < zs.length; i++) {
      const [[a, b], [c, d]] = [row(zs[i]!), row(zs[i + 1]!)];
      const [k, l] = [new Color(FIRE[i]), new Color(FIRE[i + 1])];
      for (const [q, t] of [[a, k], [b, k], [d, l], [a, k], [d, l], [c, l], [a, k], [d, l], [b, k], [a, k], [c, l], [d, l]] as const) pos.push(...q), col.push(t.r, t.g, t.b);
    }
    fire.push(hung(painted(pos, col), () => low));
  };
  glow((z) => { const w = z < 1 ? 0.8 : 0.5; return [[-w, z < 1 ? -0.2 : 0.0, z], [w, z < 1 ? -0.2 : 0.0, z]]; });
  glow((z) => { const w = z < 1 ? 0.8 : 0.48; return [drop(-w, -0.02, z), drop(w, -0.02, z)]; }, true);
  fire.push(facet(new IcosahedronGeometry(1, 1), 0xffd66a).scale(0.72, 0.42, 0.5).translate(0, -0.52, 0.35));

  const eyes = [-1, 1].map((s) => plate(EYE.map(([x, y, z]) => [s * x, y, z] as const), 0.3, (q) => (q.y > 0.98 ? 0xff9d1c : 0xffc42e)));
  const slits = [-1, 1].map((s) => held([plate([[s * 1.06, 1.13, 1.02], [s * 1.14, 1.14, 0.94], [s * 1.12, 0.74, 0.94], [s * 1.04, 0.71, 1.03]], 0.36, 0x140a10)], () => [[s < 0 ? BONE.eyeL : BONE.eyeR, 1]]).applyMatrix4(SKULL));
  const lids = [-1, 1].map((s) => held([plate(LID.map(([x, y, z]) => [s * x, y, z] as const), 0.44, (q) => (q.y > 0.9 ? RED.lo : RED.mid))], () => [[s < 0 ? BONE.lidL : BONE.lidR, 1]]).applyMatrix4(SKULL));
  return { solid: [inHead(out), ...lids], lights: [bright(inHead(eyes), 1.15), ...slits, bright(inHead(fire), 1.3)] };
}

/** `g` painted `k` times as bright. */
export function bright(g: BufferGeometry, k: number): BufferGeometry {
  const c = g.getAttribute('color');
  for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k);
  return g;
}

let built: { readonly solid: BufferGeometry; readonly lights: BufferGeometry } | undefined;
/** The whole dragon at rest: `solid` in the day's light, `lights` (eyes and fire) shine by themselves. Built once, for the look and for the collision. */
export const towerDragon = (): { readonly solid: BufferGeometry; readonly lights: BufferGeometry } => (built ??= model());

function model(): { readonly solid: BufferGeometry; readonly lights: BufferGeometry } {
  const head = skull();
  const wings = mergeGeometries([wing(-1), wing(1)])!;
  const flesh = mergeGeometries([...body(), ...breast(), ...legs(), ...head.solid])!;
  shade(wings, 0.5), shade(flesh, 0.35);
  return { solid: mergeGeometries([flesh, wings])!, lights: mergeGeometries(head.lights)! };
}

/** The ground she and the hall take: [x, z, r]; the door, the ring round the nest and the way to it stay free. */
export const DRAGON_DISCS: readonly P3[] = [
  ...Array.from({ length: 22 }, (_, k): P3 => { const a = (112 + k * 15.05) * DEG; return [Math.cos(a) * 5.6, TOWER_Z + Math.sin(a) * 5.6, 0.75]; }),
  [0, TOWER_Z, 2.1], [PAW.x, PAW.z, PAW.r], [-3.9, 14.6, 1.5], [-3.5, 17, 1.2],
];

/** What the child and the camera meet of her: her body as it is modelled at rest. */
export function dragonGuards(): BufferGeometry[] {
  const g = new BufferGeometry();
  g.setAttribute('position', towerDragon().solid.getAttribute('position').clone());
  return [g];
}

/** Painted light: a step cooler below, `front` lighter towards the plaza (the sun stands behind her by day), warm round the fire in her jaws. */
function shade(g: BufferGeometry, front: number): void {
  const [n, c, pos] = [g.getAttribute('normal'), g.getAttribute('color') as BufferAttribute, g.getAttribute('position')];
  const [fire, warm, d] = [V(HEAD.at).add(new Vector3(0.6, -1.6, 2.4)), new Color(0xff8a2a), new Vector3()];
  for (let i = 0; i < n.count; i++) {
    const k = 1 - 0.16 * Math.max(0, -n.getY(i)) + front * Math.max(0, n.getZ(i));
    d.fromBufferAttribute(pos, i).sub(fire).negate();
    const far = d.length();
    const w = 0.5 * Math.max(0, (d.x * n.getX(i) + d.y * n.getY(i) + d.z * n.getZ(i)) / far) * Math.max(0, 1 - far / 8);
    c.setXYZ(i, c.getX(i) * k + warm.r * w, c.getY(i) * k + warm.g * w, c.getZ(i) * k + warm.b * w);
  }
}

import { BufferAttribute, CatmullRomCurve3, Color, IcosahedronGeometry, Vector3, type BufferGeometry } from 'three';
import { cone, facet } from '../world/landmarks/shapes';
import { join, limb, loft, painted, plate, skin, tag, type Paint } from '../world/loft';
import { Surface, type SurfaceId } from '../world/surfaces';
import { wallR } from './dragon-tower';

/**
 * ROUGH: the great dragon on her tower: her tail wound up the shaft, her chest over the egg's door, claws in the stone, her head low
 * over whoever comes. Her own frame: y up from the mound's top, +z to the plaza and the sea, +x to the right of one who comes in.
 */

export type P3 = readonly [number, number, number];
type P4 = readonly [number, number, number, number];
export const RED = { hi: 0xe04a33, mid: 0xc63c2a, lo: 0x8f2a26, gold: 0xf4c04a, goldLo: 0xd99b33, web: 0xf08c2e, webLo: 0xcf6226, horn: 0xf6ead3, hornLo: 0xcbb391, ink: 0x2b1a24, mouth: 0x6e1f26 } as const;
const CREST = { hi: 0xffbc4a, lo: 0xff9f35 } as const;
const WEB = [RED.web, RED.webLo, 0xe07a2a, 0xd86c26] as const;

/** The tower's axis on her mound (z), the door's sill, her highest point (m) and the ground the tower takes: [x, z, r]. */
export const TOWER_Z = -4;
export const DOOR_AT = [0, TOWER_Z + 6.6] as const;
export const DRAGON_TOP = 27;
export const DRAGON_DISCS: readonly P3[] = [[0, TOWER_Z - 0.6, 5.9], [-4.4, TOWER_Z + 2.8, 1.7], [4.4, TOWER_Z + 2.8, 1.7], [-4.6, 12, 3]];

const DEG = Math.PI / 180;
const as = (s: SurfaceId, ...g: BufferGeometry[]): BufferGeometry[] => g.map((x) => tag(x, s));
const xyz = (v: Vector3): P3 => [v.x, v.y, v.z];
const V = (p: readonly number[]): Vector3 => new Vector3(p[0], p[1], p[2]);
/** A point `r` off the tower's axis at bearing `deg` (90 = the plaza's side). */
const round = (deg: number, r: number, y: number): Vector3 => new Vector3(Math.cos(deg * DEG) * r, y, TOWER_Z + Math.sin(deg * DEG) * r);

/** A round body along `path`: `skinOf` paints ring `i`, side `j` with normal `n`. */
function tube(path: readonly Vector3[], radii: readonly number[], sides: number, skinOf: (i: number, j: number, n: Vector3, p: Vector3) => number): BufferGeometry {
  const [pos, col, k] = [[] as number[], [] as number[], new Color()];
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
  const tri = (a: Vector3, b: Vector3, c: Vector3, mid: Vector3, i: number, j: number): void => {
    n.subVectors(b, a).cross(e.subVectors(c, a)).normalize();
    const m = a.clone().add(b).add(c).divideScalar(3);
    if (n.dot(e.copy(m).sub(mid)) < 0) [b, c] = [c, b], n.negate();
    // Nothing of what the stone hides.
    if ([a, b, c].every((q) => Math.hypot(q.x, q.z - TOWER_Z) < wallR(q.y) - 0.35)) return;
    k.set(skinOf(i, j, n, m));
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

/** Tail's tip to her shoulders, wound down the shaft: bearing, height, radius. */
const COIL: readonly P3[] = [
  [-592, 21.9, 0.8], [-550, 21.1, 0.96], [-505, 20.3, 1.1], [-460, 19.5, 1.22], [-415, 18.7, 1.34], [-370, 17.9, 1.45], [-325, 17.0, 1.5], [-280, 16.0, 1.64], [-240, 15.0, 1.8], [-200, 13.8, 2.0], [-160, 12.6, 2.25], [-120, 11.6, 2.55],
  [-80, 11.0, 2.8], [-45, 10.7, 2.9], [-10, 10.5, 2.95], [26, 10.2, 2.95], [58, 9.9, 3.0],
];
/** The end of her tail, swung off the stone. */
const TIP: readonly P4[] = [[9.6, 25.0, 1.4, 0.12], [7.6, 23.6, 2.4, 0.36], [4.6, 22.7, 2.6, 0.6]];
/** Her chest, then the neck: up beside the tower, and down over the plaza. */
const NECK: readonly P4[] = [[0.2, 9.9, 2.6, 3.1], [-2.2, 11.6, 3.2, 2.65], [-4.4, 12.6, 4.0, 2.25], [-5.6, 12.0, 5.7, 1.95], [-5.6, 10.6, 7.2, 1.75], [-5.2, 9.2, 8.4, 1.6]];
/** Where her skull turns on the neck, how it is held, its size. */
const query = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
const num = (k: string, or: number): number => Number(query.get(k) ?? or);
const HEAD = { at: [-5.0, 8.5, 9.0], pivot: [0, 0.2, -1.2], size: 1.9, pitch: num('pitch', 0.34), yaw: num('yaw', 0.2), roll: num('roll', 0) } as const;

const coilAt = ([a, y, r]: P3): Vector3 => round(a, (wallR(y - r * 0.4) + wallR(y + r * 0.6)) / 2 + r * 0.8, y);

function body(): BufferGeometry[] {
  const keys = [...TIP, ...COIL.map((q) => [...xyz(coilAt(q)), q[2]] as const), ...NECK];
  const line = new CatmullRomCurve3(keys.map(V));
  const m = keys.length - 1;
  const n = 64;
  const radius = (t: number): number => { const i = Math.min(m - 1, Math.floor(t * m)); const f = t * m - i; const k = f * f * (3 - 2 * f); return keys[i]![3] + (keys[i + 1]![3] - keys[i]![3]) * k; };
  const at = Array.from({ length: n + 1 }, (_, i) => line.getPoint(i / n));
  const shoulders = (TIP.length + COIL.length - 1) / m;
  // Which way her back faces: off the stone and up on the shaft, up and behind on the neck.
  const spine = (t: number): Vector3 => {
    const [d, c] = [line.getTangent(t), line.getPoint(t)];
    const k = Math.min(1, Math.max(0, (t - shoulders + 0.03) / 0.12));
    const b = new Vector3(c.x, 0, c.z - TOWER_Z).normalize().setY(0.75).lerp(new Vector3(-0.15, 1, -0.55 + Math.max(0, t - shoulders - 0.1) * 5), k);
    return b.addScaledVector(d, -b.dot(d)).normalize();
  };
  const out = as(Surface.rock, tube(at, at.map((_, i) => radius(i / n)), 11, (i, j, q, p) => {
    const t = (i + 0.5) / n;
    const back = q.dot(spine(t));
    const chest = t > shoulders - 0.02 && t < shoulders + 0.1;
    if (chest ? q.z - q.y * 0.4 > 0.62 : t > shoulders && back < -0.4) return (chest ? Math.floor(p.y * 0.9 + 20) : i) % 2 ? 0xffbe58 : 0xf0983a;
    return t < shoulders && q.y < -0.5 ? (i % 2 ? CREST.lo : RED.goldLo) : back > 0.86 ? RED.lo : (i + (j >> 1)) % 2 ? RED.hi : RED.mid;
  }));
  // Her crest: gold plates from the tail to the nape, tallest over the shoulders.
  const plates = 42;
  for (let k = 0; k < plates; k++) {
    const t = 0.03 + (k / plates) * 0.94;
    const [c, d, r, up] = [line.getPoint(t), line.getTangent(t), radius(t), spine(t)];
    const [h, w] = [0.45 + r * 0.55, 0.3 + r * 0.24];
    const foot = c.clone().addScaledVector(up, r * 0.88);
    const p = (a: number, y: number): P3 => xyz(foot.clone().addScaledVector(d, a).addScaledVector(up, y));
    out.push(plate([p(-w, 0), p(w, 0), p(w * -0.9, h + r * 0.1)], 0.16 + r * 0.05, k % 2 ? CREST.hi : CREST.lo));
  }
  // Broad plates down her chest, each over the next.
  const c = V(NECK[0]!);
  const on = (az: number, el: number, r: number): Vector3 => new Vector3(Math.sin(az * DEG) * Math.cos(el * DEG), Math.sin(el * DEG), Math.cos(az * DEG) * Math.cos(el * DEG)).multiplyScalar(r).add(c);
  for (let k = 0; k < 5; k++) {
    const [el, half] = [44 - k * 19, [34, 46, 52, 48, 38][k]!];
    const row = (e: number, r: number): Vector3[] => [-1, -0.5, 0, 0.5, 1].map((a) => on(a * half - 6, e, r));
    out.push(skin([row(el, 3.1), row(el - 21, 3.5), row(el - 22, 3.0)].map((r, i) => [...r, ...[...r].reverse().map((q) => q.clone().lerp(c, i === 1 ? 0.14 : 0.05))]), k % 2 ? 0xffc560 : 0xf3a040, 'none'));
  }
  // The spade at the tail's end, off the stone.
  const [e, d] = [at[0]!, line.getTangent(0).negate()];
  const o = new Vector3(0, 1, 0).addScaledVector(d, -d.y).normalize();
  const s = (a: number, b: number): P3 => xyz(e.clone().addScaledVector(d, a).addScaledVector(o, b));
  out.push(plate([s(-0.5, 0), s(0.3, 1.25), s(3.0, 0), s(0.3, -1.25)], 0.34, RED.web));
  return out;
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

/** Forelegs over the eaves on both sides of the door, hind legs on the hall's flanks. */
function legs(): BufferGeometry[] {
  const [L, R] = [130, 50];
  const [hl, hr] = [188, -6];
  const foot = (deg: number): P3 => xyz(round(deg, 6.3, 7.4));
  const leg = (deg: number, back: number, y: number, r: number): BufferGeometry => limb([[...xyz(round(deg - back, 5.6, y)), r], [...xyz(round(deg - back * 0.4, 8.0, y + 0.3)), r * 1.02], [...xyz(round(deg + back * 0.5, 9.5, y - 1.1)), r * 0.66], [...xyz(round(deg + back * 0.2, 8.0, y - 2.4)), r * 0.42], [...foot(deg), r * 0.46]], muscle, 8);
  return [
    ...as(Surface.rock,
      limb([[-1.6, 10.2, 1.8, 1.9], [-4.8, 10.2, 1.8, 1.75], [-7.4, 9.6, 2.6, 1.2], [-6.2, 8.4, 1.8, 0.92], [...foot(L), 0.95]], muscle, 8),
      limb([[2.4, 10.6, 2.6, 2.0], [5.0, 10.9, 3.4, 1.85], [7.2, 9.8, 4.2, 1.25], [6.0, 8.5, 2.8, 0.95], [...foot(R), 0.95]], muscle, 8),
      leg(hl, -14, 11.4, 2.2), leg(hr, 14, 10.6, 2.4)),
    ...grip(L, 1.0), ...grip(R, 1.0), ...grip(hl, 0.9), ...grip(hr, 0.9),
    // Spurs at the elbows.
    ...[-1, 1].map((s) => plate([[s * 6.6, 10.6, 3.2], [s * 7.6, 10.2, 4.2], [s * 8.6, 11.9, 2.4]], 0.3, CREST.hi)),
  ];
}

/** One wing spread wide: arm, four fingers, skin hung in scallops between them, a thumb claw at the wrist. */
function wing(s: number): BufferGeometry[] {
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
  return out;
}

/** How far her jaw hangs open (rad), and where it hinges. */
const JAW = { open: num('jaw', 0.56), y: -0.12, z: -0.5 } as const;
const jawed = (g: BufferGeometry): BufferGeometry => g.translate(0, -JAW.y, -JAW.z).rotateX(JAW.open).translate(0, JAW.y, JAW.z);
const EYE = [[0.72, 0.8, 1.4], [1.02, 0.66, 1.02], [1.5, 1.02, 0.4], [1.12, 1.16, 0.96]] as const;
const FIRE = [0xfff0b0, 0xffc04a, 0xff7a22, 0xc23a18, 0x6e1f26] as const;

/** Her head, jaws open, eyes narrow under the brow: `solid` in the day's light, `eyes` and `fire` shine. */
function skull(): { readonly solid: BufferGeometry; readonly eyes: BufferGeometry; readonly fire: BufferGeometry } {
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
    out.push(plate([[s * 1.18, 0.1, 0.5], [s * 1.2, 0.2, -0.5], drop(s * 0.98, -0.2, -0.2), drop(s * 0.98, -0.2, 0.75)], 0.14, RED.lo));
    for (const [z, x, h, r] of [[3.2, 0.52, 1.05, 0.17], [2.75, 0.62, 0.5, 0.12], [2.3, 0.56, 0.4, 0.11], [1.85, 0.6, 0.5, 0.12], [1.4, 0.68, 0.4, 0.11], [0.95, 0.86, 0.34, 0.1]] as const) out.push(cone(r, h, 4, 0xffffff).rotateX(Math.PI).translate(s * x, 0.2, z));
    out.push(cone(0.1, 0.34, 4, 0xffffff).rotateX(Math.PI).translate(s * 0.18, 0.2, 3.5));
    for (const [z, x, h, r] of [[2.98, 0.42, 0.95, 0.16], [2.5, 0.54, 0.42, 0.11], [2.05, 0.56, 0.46, 0.12], [1.6, 0.62, 0.38, 0.11], [1.15, 0.74, 0.32, 0.1]] as const) out.push(jawed(cone(r, h, 4, 0xffffff, s * x, -0.16, z)));
  }
  // Horn on the snout, chin spike, crest between the horns.
  out.push(cone(0.2, 0.8, 4, RED.horn).rotateX(-0.4).translate(0, 0.9, 2.85), jawed(cone(0.2, 0.8, 4, CREST.hi).rotateX(Math.PI - 0.5).translate(0, -0.55, 2.9)));
  for (const [z, h] of [[0.7, 0.35], [-0.2, 0.7], [-1.1, 1.0]] as const) out.push(plate([[0, 1.15, z + 0.4], [0, 1.25, z - 0.5], [0, 1.45 + h, z - 0.9]], 0.22, CREST.hi));

  // The fire deep in her throat, its glow along the palate and the tongue.
  const fire: BufferGeometry[] = [];
  const glow = (row: (z: number) => readonly [P3, P3]): void => {
    const zs = [-0.3, 0.5, 1.2, 2.0, 2.9];
    const [pos, col] = [[] as number[], [] as number[]];
    for (let i = 0; i + 1 < zs.length; i++) {
      const [[a, b], [c, d]] = [row(zs[i]!), row(zs[i + 1]!)];
      const [k, l] = [new Color(FIRE[i]), new Color(FIRE[i + 1])];
      for (const [q, t] of [[a, k], [b, k], [d, l], [a, k], [d, l], [c, l], [a, k], [d, l], [b, k], [a, k], [c, l], [d, l]] as const) pos.push(...q), col.push(t.r, t.g, t.b);
    }
    fire.push(painted(pos, col));
  };
  glow((z) => { const w = z < 1 ? 0.8 : 0.5; return [[-w, z < 1 ? -0.2 : 0.0, z], [w, z < 1 ? -0.2 : 0.0, z]]; });
  glow((z) => { const w = z < 1 ? 0.8 : 0.48; return [drop(-w, -0.02, z), drop(w, -0.02, z)]; });
  fire.push(facet(new IcosahedronGeometry(1, 1), 0xffd66a).scale(0.72, 0.42, 0.5).translate(0, -0.52, 0.35));

  const eyes = [-1, 1].flatMap((s) => [
    plate(EYE.map(([x, y, z]) => [s * x, y, z] as const), 0.3, (q) => (q.y > 0.98 ? 0xff9d1c : 0xffc42e)),
    plate([[s * 1.06, 1.13, 1.02], [s * 1.14, 1.14, 0.94], [s * 1.12, 0.74, 0.94], [s * 1.04, 0.71, 1.03]], 0.36, 0x140a10),
  ]);
  const { at, pivot: [px, py, pz], size, pitch, yaw, roll } = HEAD;
  const set = (g: BufferGeometry): BufferGeometry => g.translate(-px, -py, -pz).scale(size, size, size).rotateZ(roll).rotateX(pitch).rotateY(yaw).translate(...at);
  return { solid: set(join(out)), eyes: set(join(eyes)), fire: set(join(fire)) };
}

/** The whole dragon: what the day lights, and what shines. */
export function towerDragon(): { readonly solid: BufferGeometry; readonly eyes: BufferGeometry; readonly fire: BufferGeometry } {
  const head = skull();
  const wings = join([...wing(-1), ...wing(1)]);
  const flesh = join([...body(), ...legs(), head.solid]);
  shade(wings, 0.5), shade(flesh, 0.3);
  return { solid: join([flesh, wings]), eyes: head.eyes, fire: head.fire };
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

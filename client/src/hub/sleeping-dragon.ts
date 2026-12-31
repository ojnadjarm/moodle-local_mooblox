import { BufferAttribute, CatmullRomCurve3, Color, Vector3, type BufferGeometry } from 'three';
import { bakeAo, cone } from '../world/landmarks/shapes';
import { join, limb, loft, painted, plate, tag, type Paint } from '../world/loft';
import { Surface, type SurfaceId } from '../world/surfaces';

/**
 * ROUGH: the great dragon asleep in the middle of the hub, curled round her egg on a low mound, her face to the plaza. Her own
 * frame: y up from the mound's top, +z to the plaza and the sea, +x to the right of one who comes in from the harbour.
 */

export type P3 = readonly [number, number, number];
type P4 = readonly [number, number, number, number];
export const RED = { hi: 0xe8553c, mid: 0xd4472f, lo: 0xa9332b, gold: 0xf4c04a, goldLo: 0xd99b33, web: 0xf59a35, webLo: 0xd8702a, horn: 0xf6ead3, hornLo: 0xd2bc9a, ink: 0x2b2030, mouth: 0x8e2f34 } as const;
const CREST = { hi: 0xffbc4a, lo: 0xff9f35 } as const;
const MOSS = [0x7fae4e, 0x6a9a48] as const;

/** Where the egg lies [x, z], and her highest point (m). */
export const EGG_AT = [-0.9, 5.6] as const;
export const DRAGON_TOP = 14;
/** The ground she takes on her mound: [x, z, r]. */
export const DRAGON_DISCS: readonly P3[] = [
  [-6.2, 18.2, 0.8], [-8.8, 16.9, 1], [-11.4, 14.2, 1.2], [-13, 10.6, 1.5], [-13.8, 6, 1.8], [-13.4, 1.4, 2.2], [-11.4, -3.6, 3.2], [-7.6, -7.6, 4], [-2.4, -9.6, 4.2], [3, -9.4, 4.2], [8, -6.6, 4], [11.2, -2, 3], [12, 2.6, 2.4], [10.4, 7, 2.4],
  [7, 10.4, 2.6], [4.8, 13, 1.8], [-0.9, 5.6, 3], [-4.6, 5.4, 1.4], [-3, 0.6, 2], [3.2, 7, 1.4], [6, 2, 2], [-8.4, 3.4, 1.8],
];

const as = (s: SurfaceId, ...g: BufferGeometry[]): BufferGeometry[] => g.map((x) => tag(x, s));
const xyz = (v: Vector3): P3 => [v.x, v.y, v.z];
const V = (p: readonly number[]): Vector3 => new Vector3(p[0], p[1], p[2]);

/** A round body along `path`: `skinOf` paints ring `i`, side `j` with normal `n`. */
function tube(path: readonly Vector3[], radii: readonly number[], sides: number, skinOf: (i: number, j: number, n: Vector3, p: Vector3) => number, flat = 1): BufferGeometry {
  const [pos, col, k] = [[] as number[], [] as number[], new Color()];
  const rings = path.map((c, i) => {
    const t = path[Math.min(path.length - 1, i + 1)]!.clone().sub(path[Math.max(0, i - 1)]!).normalize();
    const side = new Vector3(0, 1, 0).cross(t).normalize();
    const up = t.clone().cross(side);
    return Array.from({ length: sides }, (_, j) => {
      const a = ((j + 0.5 + (i % 2 ? 0.25 : -0.25)) / sides) * Math.PI * 2;
      return c.clone().addScaledVector(side, Math.cos(a) * radii[i]!).addScaledVector(up, Math.sin(a) * radii[i]! * flat);
    });
  });
  const [n, e] = [new Vector3(), new Vector3()];
  const tri = (a: Vector3, b: Vector3, c: Vector3, mid: Vector3, i: number, j: number): void => {
    n.subVectors(b, a).cross(e.subVectors(c, a)).normalize();
    const m = a.clone().add(b).add(c).divideScalar(3);
    if (n.dot(e.copy(m).sub(mid)) < 0) [b, c] = [c, b], n.negate();
    // Nothing of what the ground hides.
    if (Math.max(a.y, b.y, c.y) < (Math.hypot(m.x, m.z) > 16.6 ? -1.6 : -0.1)) return;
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

/** Tail's tip to the base of her skull: middle and radius. */
const SPINE: readonly P4[] = [
  [-4.0, -1.2, 18.5, 0.12], [-6.4, -1.1, 18.2, 0.42], [-9.0, -0.8, 16.8, 0.72], [-11.4, 0.2, 14.3, 0.98], [-13.0, 1.0, 10.8, 1.2], [-13.9, 1.2, 6.4, 1.45], [-13.6, 1.5, 1.4, 1.9], [-11.9, 2.1, -3.4, 2.75], [-8.4, 2.8, -7.6, 3.7],
  [-3.8, 3.1, -9.6, 4.1], [1.2, 3.3, -10.0, 4.2], [5.8, 3.5, -8.4, 4.1], [9.4, 3.5, -5.0, 3.4], [11.6, 3.2, -0.9, 2.5], [12.1, 2.8, 3.2, 2.05], [10.8, 2.4, 6.8, 1.8], [8.6, 2.1, 9.0, 1.62],
];
/** Her skull's place and which way it looks (rad from +z towards +x). */
export const SKULL = { at: [7.6, 1.62, 9.9], yaw: -0.42, size: 1.72 } as const;

function body(): BufferGeometry[] {
  const line = new CatmullRomCurve3(SPINE.map(V));
  const n = 46;
  const m = SPINE.length - 1;
  const radius = (t: number): number => { const i = Math.min(m - 1, Math.floor(t * m)); const f = t * m - i; const k = f * f * (3 - 2 * f); return SPINE[i]![3] + (SPINE[i + 1]![3] - SPINE[i]![3]) * k; };
  const at = Array.from({ length: n + 1 }, (_, i) => line.getPoint(i / n));
  const mossy = (p: Vector3): number => Math.sin(p.x * 0.9 + 1.3) + Math.cos(p.z * 1.1 - 0.4) + Math.sin((p.x + p.z) * 0.6);
  const out = as(Surface.rock, tube(at, at.map((_, i) => radius(i / n)), 11, (i, j, q, p) => (q.y > 0.72 && mossy(p) > 0.9 && i > 12 && i < 36 ? MOSS[(i + j) % 2]! : q.y < -0.35 ? CREST.lo : q.y > 0.86 ? RED.lo : (i + (j >> 1)) % 2 ? RED.hi : RED.mid)));
  // Her crest: gold plates from the tail to the nape, tallest over the back.
  const plates = 34;
  for (let k = 0; k < plates; k++) {
    const t = 0.05 + (k / plates) * 0.92;
    const [c, d, r] = [line.getPoint(t), line.getTangent(t), radius(t)];
    const h = 0.35 + r * 0.42;
    const w = 0.28 + r * 0.2;
    const foot = c.clone().add(new Vector3(0, r * 0.9, 0));
    const p = (a: number, y: number): P3 => xyz(foot.clone().addScaledVector(d, a).add(new Vector3(0, y, 0)));
    out.push(plate([p(-w, 0), p(w, 0), p(w * -0.7, h + r * 0.1)], 0.16 + r * 0.05, k % 2 ? CREST.hi : CREST.lo));
  }
  // The spade at the tail's end.
  out.push(plate([[-4.6, -1.25, 18.2], [-3.9, -0.55, 17.7], [-2.7, -1.15, 18.4], [-3.7, -1.35, 19.3]], 0.26, RED.web));
  return out;
}

const muscle: Paint = (q, n) => (n.y < -0.4 ? RED.goldLo : (Math.floor(q.y * 1.2 + 20) + Math.floor((q.x + q.z) * 0.8 + 40)) % 2 ? RED.hi : RED.mid);

/** Three toes with claws at `q`, pointing along (dx, dz). */
function paw(q: P3, dx: number, dz: number, size: number): BufferGeometry[] {
  const d = Math.hypot(dx, dz);
  const [ux, uz] = [dx / d, dz / d];
  return [-1, 0, 1].flatMap((k) => {
    const [sx, sz] = [-uz * k * size * 0.78, ux * k * size * 0.78];
    const p = (a: number, y: number): P3 => [q[0] + sx + ux * a * size + sx * a * 0.12, y, q[2] + sz + uz * a * size + sz * a * 0.12];
    return [
      limb([[...p(-0.5, size * 0.62), size * 0.6], [...p(0.5, size * 0.66), size * 0.55], [...p(1.2, size * 0.42), size * 0.42]], k ? RED.hi : RED.mid, 6),
      limb([[...p(1.25, size * 0.46), size * 0.3], [...p(1.75, size * 0.34), size * 0.19], [...p(2.15, 0.04), 0.03]], RED.horn, 5),
    ];
  });
}

/** Her forelegs round the egg, and the hind leg folded inside the tail. */
function legs(): BufferGeometry[] {
  return [
    ...as(Surface.rock,
      limb([[6.4, 3.0, -5.6, 2.0], [3.4, 2.5, -2.6, 1.55], [-0.4, 1.4, -0.2, 1.15], [-3.4, 0.95, 1.8, 0.95], [-4.7, 0.8, 4.4, 0.86], [-4.6, 0.7, 6.0, 0.8]], muscle, 8),
      limb([[9.4, 2.8, -3.6, 1.9], [7.6, 2.0, 0.2, 1.4], [5.4, 1.1, 3.2, 1.05], [3.7, 0.85, 5.6, 0.88], [3.1, 0.7, 7.2, 0.8]], muscle, 8),
      limb([[-9.4, 3.4, -6.4, 2.6], [-8.4, 2.9, -2.8, 2.5], [-8.6, 1.9, 0.6, 1.55], [-9.4, 1.0, 1.6, 1.0], [-8.9, 0.75, 3.6, 0.85]], muscle, 8)),
    ...paw([-4.5, 0, 6.8], 0.25, 1, 0.95), ...paw([2.9, 0, 8.0], -0.3, 1, 0.95), ...paw([-8.6, 0, 4.4], 0.4, 1, 0.85),
  ];
}

interface Wing { readonly root: P3; readonly elbow: P3; readonly wrist: P3; readonly tips: readonly P3[]; readonly hem: P3; readonly bow: P3 }
/** The far wing stands folded behind her back; the near one lies over her flank like a blanket. */
const WINGS: readonly Wing[] = [
  { root: [9.4, 5.6, -7.0], elbow: [11.6, 9.4, -9.6], wrist: [8.2, 13.6, -11.4], tips: [[-8.4, 11.6, -12.8], [-9.8, 7.6, -13.4], [-7.0, 4.2, -13.8], [-0.6, 2.4, -14.4]], hem: [6.6, 3.4, -12.4], bow: [0, 1.1, -0.5] },
  { root: [7.4, 6.4, -4.4], elbow: [8.8, 8.6, -5.4], wrist: [5.6, 10.2, -6.2], tips: [[-7.6, 7.6, -6.6], [-6.6, 5.2, -4.4], [-3.0, 3.7, -4.0], [1.2, 3.0, -3.4]], hem: [4.6, 4.2, -3.8], bow: [0, 0.8, 0.9] },
];
function wing({ root, elbow, wrist, tips, hem, bow }: Wing): BufferGeometry[] {
  const [R, E, W, H, B] = [root, elbow, wrist, hem, bow].map(V) as [Vector3, Vector3, Vector3, Vector3, Vector3];
  const T = tips.map(V);
  const out = as(Surface.rock, limb([[...root, 1.05], [...elbow, 0.72], [...wrist, 0.5]], (_, n) => (n.y > 0 ? RED.hi : RED.mid), 7));
  out.push(limb([[...wrist, 0.4], [wrist[0] + 0.7, wrist[1] + 1.0, wrist[2] + 0.2, 0.26], [wrist[0] + 1.9, wrist[1] + 1.5, wrist[2] + 0.5, 0.03]], RED.horn, 5));
  const mids = T.map((q, k) => W.clone().lerp(q, 0.5).addScaledVector(B, 1 - k * 0.2));
  T.forEach((q, k) => out.push(limb([[...xyz(W), 0.42], [...xyz(mids[k]!), 0.31], [...xyz(q), 0.06]], k ? RED.mid : RED.hi, 6)));
  const web = (a: Vector3, b: Vector3, c: Vector3, colour: number): void => void out.push(plate([xyz(a), xyz(b), xyz(c)], 0.12, colour));
  for (let k = 0; k + 1 < T.length; k++) {
    const [m, o, q, r] = [mids[k]!, mids[k + 1]!, T[k]!, T[k + 1]!];
    const dip = q.clone().lerp(r, 0.5).lerp(W, 0.2);
    const fold = m.clone().lerp(o, 0.5).addScaledVector(B, -0.35);
    web(W, m, fold, RED.web), web(W, fold, o, RED.webLo), web(m, q, dip, RED.web), web(m, dip, fold, 0xe98830), web(fold, dip, o, RED.webLo), web(o, dip, r, 0xe07a2c);
  }
  const [last, tip] = [mids.at(-1)!, T.at(-1)!];
  const dip = tip.clone().lerp(H, 0.5).lerp(E, 0.16);
  web(W, last, E, RED.web), web(E, last, dip, 0xe98830), web(last, tip, dip, RED.webLo), web(E, dip, H, RED.web), web(E, H, R, RED.webLo);
  return out;
}

/** Her head asleep: jaws shut, lids down, chin on the grass; looking along +z round where the neck ends. */
function skull(): BufferGeometry[] {
  const top: Paint = (q, n) => (n.y < -0.6 ? RED.mouth : n.y > 0.55 ? (Math.floor(q.z * 1.6 + 20) % 2 ? RED.hi : 0xf06a4a) : Math.floor(q.z * 1.6 + 20) % 2 ? RED.mid : RED.hi);
  const out: BufferGeometry[] = [
    ...as(Surface.rock, loft([{ z: -1.9, y: 0.1, w: 0.66, h: 0.66 }, { z: -1.15, y: 0.42, w: 1.12, h: 0.95 }, { z: -0.1, y: 0.56, w: 1.22, h: 0.86 }, { z: 0.85, y: 0.48, w: 0.9, h: 0.62 }, { z: 2.3, y: 0.4, w: 0.7, h: 0.44 }, { z: 3.15, y: 0.42, w: 0.76, h: 0.48 }, { z: 3.62, y: 0.34, w: 0.5, h: 0.3 }], top)),
    ...as(Surface.rock, loft([{ z: -1.25, y: -0.36, w: 0.86, h: 0.46 }, { z: 0.1, y: -0.46, w: 0.92, h: 0.42 }, { z: 1.7, y: -0.44, w: 0.66, h: 0.34 }, { z: 2.9, y: -0.4, w: 0.62, h: 0.34 }, { z: 3.38, y: -0.32, w: 0.38, h: 0.2 }], (_, n) => (n.y > 0.6 ? RED.mouth : n.y < -0.3 ? RED.goldLo : RED.gold))),
  ];
  for (const s of [-1, 1]) {
    const horn = [[0.62, 1.2, -0.75, 0.38], [0.98, 1.85, -1.75, 0.32], [1.32, 2.5, -2.7, 0.25], [1.5, 3.2, -3.4, 0.15], [1.36, 3.9, -3.8, 0.03]] as const;
    for (let k = 0; k + 1 < horn.length; k++) out.push(limb([horn[k]!, horn[k + 1]!].map(([x, y, z, r]) => [s * x, y, z, r] as const), k % 2 ? RED.hornLo : RED.horn, 6));
    out.push(limb([[s * 1.05, 0.55, -1.0, 0.24], [s * 1.75, 0.75, -2.0, 0.17], [s * 2.05, 1.25, -2.8, 0.03]], RED.hornLo, 5));
    // The frill, let down in her sleep.
    const [hinge, a, b, c]: P3[] = [[s * 0.95, 0.1, -0.6], [s * 2.0, 1.2, -1.7], [s * 2.35, 0.1, -1.9], [s * 1.8, -0.8, -1.5]];
    out.push(plate([hinge!, a!, b!], 0.12, RED.web), plate([hinge!, b!, c!], 0.12, RED.webLo));
    for (const q of [a!, b!, c!]) out.push(limb([[...hinge!, 0.16], [...q, 0.03]], RED.mid, 4));
    // The shut eye: a full lid, its dark lash line sagging in the middle, a soft brow over it.
    out.push(limb([[s * 0.62, 0.9, 1.5, 0.12], [s * 0.86, 1.0, 1.02, 0.46, 0.9], [s * 1.12, 0.98, 0.35, 0.52, 0.9], [s * 1.2, 0.9, -0.35, 0.16]], 0xf58a63, 8));
    out.push(limb([[s * 0.7, 1.0, 1.72, 0.05], [s * 1.06, 0.74, 1.5, 0.1], [s * 1.42, 0.68, 0.98, 0.115], [s * 1.62, 0.78, 0.4, 0.1], [s * 1.6, 1.0, -0.1, 0.05]], RED.ink, 5));
    for (const [x, y, z, a, b] of [[1.1, 0.74, 1.5, 0.12, 0.3], [1.44, 0.68, 0.98, 0.3, 0.2], [1.63, 0.78, 0.42, 0.34, 0.04]] as const) out.push(limb([[s * x, y, z, 0.06], [s * (x + a), y - 0.22, z + b, 0.015]], RED.ink, 4));
    out.push(plate([[s * 0.3, 1.2, 1.62], [s * 0.86, 1.52, 1.2], [s * 1.4, 1.62, -0.3], [s * 0.66, 1.62, -0.6]], 0.24, RED.lo));
    out.push(limb([[s * 0.36, 0.78, 3.42, 0.14], [s * 0.5, 0.66, 3.6, 0.08]], RED.ink, 5));
    out.push(limb([[s * 0.3, 0.72, 2.9, 0.2], [s * 0.4, 0.8, 3.3, 0.2], [s * 0.52, 0.62, 3.62, 0.1]], RED.hi, 6));
    for (const [z, h] of [[2.75, 0.42], [1.9, 0.26], [1.2, 0.3]] as const) out.push(cone(0.13, h, 4, 0xffffff).rotateX(Math.PI).translate(s * (z > 2 ? 0.68 : 0.72), 0.04, z));
  }
  out.push(cone(0.22, 0.8, 4, RED.horn).rotateX(-0.35).translate(0, 0.82, 2.95));
  for (const [z, h] of [[0.6, 0.5], [-0.3, 0.75], [-1.15, 0.9]] as const) out.push(plate([[0, 1.05, z + 0.35], [0, 1.15, z - 0.45], [0, 1.4 + h, z - 0.7]], 0.2, RED.gold));
  const k = SKULL.size;
  return out.map((g) => g.scale(k, k, k).rotateY(SKULL.yaw).translate(...SKULL.at));
}

/** Turf grown up against her where she has lain longest: her back's far side, her haunch, under her neck. */
function turf(lawn: number): BufferGeometry[] {
  const bank = (path: readonly P4[]): BufferGeometry => tag(limb(path.map(([x, y, z, r]) => [x, y, z, r, 0.7] as const), (_, n) => (n.y > 0.5 ? lawn : MOSS[1]), 8), Surface.grass);
  return [
    bank([[-14.6, -0.8, 1.6, 0.9], [-14.2, -0.6, -2.6, 2.1], [-11.2, -0.5, -8.0, 2.7], [-6.2, -0.4, -12.2, 2.9], [0.4, -0.5, -13.8, 2.6], [6.4, -0.5, -12.4, 2.8], [11.2, -0.5, -8.6, 2.6], [14.0, -0.7, -3.4, 1.9], [14.6, -0.9, 1.6, 1.0]]),
  ];
}

/** The whole dragon in one geometry. */
export function sleepingDragon(lawn: number): BufferGeometry {
  const g = bakeAo(join([...body(), ...legs(), ...WINGS.flatMap(wing), ...skull(), ...turf(lawn)]), 0, 2.4, 0.3);
  // Under the wings and the belly the light is a step cooler.
  const [n, c] = [g.getAttribute('normal'), g.getAttribute('color') as BufferAttribute];
  for (let i = 0; i < n.count; i++) {
    const k = 1 - 0.16 * Math.max(0, -n.getY(i));
    c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * (k + 0.03));
  }
  return g;
}

import { Euler, Matrix4, Quaternion, Vector3, type Bone, type BufferGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Kid } from '../world/clockwork';
import { cone } from '../world/landmarks/shapes';
import { block, limb, loft, plate, type Paint } from '../world/loft';
import type { P3 } from './dragon-look';
import { BONE, bright, EYE, held, HEAD, LID, LID_LINE, TOWER_Z } from './tower-dragon';

/** The great dragon's young one: her head and her eyes in the egg's teal, wings like embers. Sitting in the nest, y up from its floor, looking along +z; and how the egg opens. */
const TEAL = { hi: 0x3fb3a6, mid: 0x2b968e, lo: 0x1c6a6c } as const;
const GOLD = { hi: 0xf4c35a, lo: 0xdd9f3c } as const;
const EMBER = { hi: 0xff9a3a, mid: 0xf27426, lo: 0xd2481f } as const;
const HORN = 0xf6ead3;
const INK = 0x140a10;

/** Where the neck turns, and the head on it: its place, size and tilt; the mother's snout is `SNOUT` as long past `z`. */
const NECK = [0, 1.5, 0.16] as const;
const SIT = { at: [0, 2.06, 0.4], size: 0.235, pitch: 0.12 } as const;
const SNOUT = { z: 0.3, k: 0.56 } as const;
const WING = [0.3, 1.34, -0.2] as const;
const TAIL = [0.1, 0.45, -0.55] as const;
const SKULL = new Matrix4().makeTranslation(...SIT.at).multiply(new Matrix4().makeRotationX(SIT.pitch)).scale(new Vector3(SIT.size, SIT.size, SIT.size)).multiply(new Matrix4().makeTranslation(0, -0.2, 0.9));

const shy = (z: number): number => (z > SNOUT.z ? SNOUT.z + (z - SNOUT.z) * SNOUT.k : z);
/** Her snout drawn in to a young one's. */
function young(g: BufferGeometry): BufferGeometry {
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setZ(i, shy(p.getZ(i)));
  g.computeVertexNormals();
  return g;
}
const ease = (a: number, b: number, t: number): number => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };

function head(): { flesh: BufferGeometry[]; lids: BufferGeometry[]; eyes: BufferGeometry[]; slits: BufferGeometry[] } {
  const top: Paint = (q, n) => (n.y < -0.6 ? TEAL.lo : Math.floor(q.z * 1.6 + 20) % 2 ? TEAL.mid : TEAL.hi);
  const flesh: BufferGeometry[] = [
    loft([{ z: -1.7, y: 0.2, w: 0.62, h: 0.62 }, { z: -1.0, y: 0.5, w: 1.16, h: 0.96 }, { z: -0.1, y: 0.62, w: 1.34, h: 0.88 }, { z: 0.5, y: 0.56, w: 1.24, h: 0.74 }, { z: 1.3, y: 0.42, w: 0.74, h: 0.5 }, { z: 2.4, y: 0.36, w: 0.6, h: 0.4 }, { z: 3.2, y: 0.4, w: 0.64, h: 0.42 }, { z: 3.62, y: 0.32, w: 0.42, h: 0.26 }], top),
    loft([{ z: -0.9, y: -0.28, w: 0.86, h: 0.34 }, { z: 0.4, y: -0.3, w: 0.9, h: 0.26 }, { z: 1.7, y: -0.2, w: 0.6, h: 0.2 }, { z: 2.9, y: -0.14, w: 0.54, h: 0.2 }, { z: 3.3, y: -0.08, w: 0.34, h: 0.14 }], (_, n) => (n.y < -0.3 ? GOLD.lo : GOLD.hi)),
    plate([[0, 1.3, 0.5], [0, 1.4, -0.3], [0, 2.1, -0.7]], 0.2, EMBER.hi), plate([[0, 1.35, -0.4], [0, 1.25, -1.2], [0, 1.95, -1.7]], 0.2, EMBER.mid),
  ];
  const [lids, eyes, slits]: [BufferGeometry[], BufferGeometry[], BufferGeometry[]] = [[], [], []];
  for (const s of [-1, 1]) {
    const on = (q: readonly (readonly number[])[]): P3[] => q.map(([x, y, z]) => [s * x!, y!, z!] as const);
    flesh.push(limb([[s * 0.7, 1.2, -0.6, 0.34], [s * 1.0, 1.75, -1.3, 0.24], [s * 1.25, 1.95, -2.1, 0.03]], HORN, 5));
    flesh.push(limb([[s * 1.05, 0.5, -0.8, 0.24], [s * 1.6, 0.6, -1.5, 0.03]], HORN, 4));
    // A small frill, and the brow that makes her look.
    flesh.push(plate([[s * 1.0, 0.3, -0.6], [s * 2.0, 1.1, -1.3], [s * 1.75, 0.3, -1.3]], 0.12, EMBER.hi), plate([[s * 1.0, 0.1, -0.6], [s * 1.75, 0.3, -1.3], [s * 1.5, -0.55, -1.2]], 0.12, EMBER.mid));
    flesh.push(limb([[s * 0.3, 0.96, 1.75, 0.1], [s * 0.72, 1.18, 1.4, 0.2], [s * 1.2, 1.37, 0.9, 0.25], [s * 1.54, 1.48, 0.25, 0.19], [s * 1.72, 1.62, -0.5, 0.03]], TEAL.lo, 5));
    flesh.push(plate(EYE.map(([x, y, z], k) => [s * (x + [-0.12, 0, 0.12, 0][k]!), y + [0, -0.16, 0, 0.2][k]!, z + [0.06, 0, -0.1, 0][k]!] as const), 0.2, INK));
    flesh.push(limb([[s * 0.3, 0.74, 2.7, 0.06], [s * 0.38, 0.78, 3.2, 0.13], [s * 0.36, 0.62, 3.56, 0.06]], TEAL.mid, 5));
    flesh.push(cone(0.09, 0.3, 4, 0xffffff).rotateX(Math.PI).translate(s * 0.5, 0.1, 3.0));
    eyes.push(plate(on(EYE), 0.3, (q) => (q.y > 0.98 ? 0xff9d1c : 0xffc42e)));
    slits.push(plate(on([[1.06, 1.13, 1.02], [1.14, 1.14, 0.94], [1.12, 0.74, 0.94], [1.04, 0.71, 1.03]]), 0.36, INK));
    lids.push(plate(on(LID), 0.44, (q) => (q.y > 0.9 ? TEAL.lo : TEAL.mid)));
  }
  return { flesh: flesh.map(young), lids: lids.map(young), eyes: eyes.map(young), slits: slits.map(young) };
}

/** The young one at rest: what is painted by the hall's light, and the eyes, which shine by themselves. */
export function hatchling(): { flesh: BufferGeometry; eyes: BufferGeometry } {
  const h = head();
  const hide: Paint = (q, n) => (n.z > 0.5 && Math.abs(q.x) < 0.3 ? (Math.floor(q.y * 5.5) % 2 ? GOLD.hi : GOLD.lo) : (Math.floor(q.y * 3.2 + 9) + Math.floor(Math.atan2(q.x, q.z) * 2.5 + 20)) % 2 ? TEAL.hi : TEAL.mid);
  const scales: Paint = (q, n) => (n.y < -0.5 ? TEAL.lo : Math.floor((q.y + q.z) * 4 + 20) % 2 ? TEAL.hi : TEAL.mid);
  const trunk = held([limb([[0, 0.3, -0.5, 0.36], [0, 0.55, -0.35, 0.54], [0, 0.95, -0.05, 0.55], [0, 1.28, 0.12, 0.43], [0, 1.58, 0.17, 0.28], [0, 1.85, 0.22, 0.24], [0, 2.1, 0.34, 0.26]], hide, 10)], (p) => { const k = ease(1.35, 1.95, p.y); return [[BONE.pup, 1 - k], [BONE.pupHead, k]]; });
  const legs: BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    legs.push(limb([[s * 0.42, 0.55, -0.35, 0.34], [s * 0.66, 0.5, 0.1, 0.31], [s * 0.64, 0.16, 0.4, 0.2]], scales, 7));
    // The forepaws rest on the shell's rim.
    legs.push(limb([[s * 0.34, 1.22, 0.2, 0.22], [s * 0.47, 0.92, 0.6, 0.17], [s * 0.42, 0.93, 1.02, 0.12]], scales, 6), block(0.3, 0.16, 0.34, TEAL.hi, s * 0.42, 0.95, 1.18, 0.8));
    for (const k of [-1, 0, 1]) legs.push(limb([[s * 0.42 + k * 0.1, 0.97, 1.32, 0.05], [s * 0.42 + k * 0.1, 0.93, 1.42, 0.035], [s * 0.42 + k * 0.1, 0.86, 1.45, 0.006]], HORN, 4));
  }
  for (const [y, z, r] of [[1.75, -0.06, 0.2], [1.45, -0.24, 0.24], [1.05, -0.58, 0.24], [0.7, -0.88, 0.2]] as const) legs.push(plate([[0, y + r * 0.8, z + 0.1], [0, y - r * 0.7, z], [0, y + r * 0.5, z - r]], 0.07, EMBER.hi));
  const tail = [limb([[0.1, 0.42, -0.6, 0.27], [0.62, 0.5, -0.98, 0.2], [1.15, 0.78, -0.86, 0.14], [1.5, 1.02, -0.4, 0.09], [1.58, 1.3, 0.02, 0.05]], scales, 6), plate([[1.56, 1.24, -0.08], [1.34, 1.52, 0.02], [1.62, 1.86, 0.2], [1.82, 1.46, 0.1]], 0.07, EMBER.hi)];
  const bone = (b: number, parts: readonly BufferGeometry[]): BufferGeometry => held(parts, () => [[b, 1]]);
  const inHead = (b: number, parts: readonly BufferGeometry[]): BufferGeometry => bone(b, parts).applyMatrix4(SKULL);
  const wings = [-1, 1].map((s) => {
    const [root, wrist]: [P3, P3] = [[s * WING[0], WING[1], WING[2]], [s * 0.86, 1.98, -0.52]];
    const tips: P3[] = [[s * 1.78, 2.42, -0.42], [s * 1.9, 1.72, -0.46], [s * 1.5, 1.2, -0.5], [s * 0.42, 0.98, -0.42]];
    const out: BufferGeometry[] = [limb([[...root, 0.1], [...wrist, 0.07]], TEAL.mid, 5), cone(0.05, 0.22, 4, HORN, wrist[0], wrist[1] + 0.03, wrist[2])];
    tips.forEach((q, k) => {
      if (k < 3) out.push(limb([[...wrist, 0.055], [...q, 0.012]], TEAL.lo, 4));
      if (!k) return;
      const p = tips[k - 1]!;
      const dip: P3 = [0, 1, 2].map((i) => ((p[i]! + q[i]!) / 2) * 0.78 + wrist[i]! * 0.22) as unknown as P3;
      out.push(plate([wrist, p, dip], 0.035, k % 2 ? EMBER.hi : EMBER.mid), plate([wrist, dip, q], 0.035, k % 2 ? EMBER.mid : EMBER.lo));
    });
    return bone(s < 0 ? BONE.pupWingL : BONE.pupWingR, out);
  });
  return {
    flesh: mergeGeometries([trunk, bone(BONE.pup, legs), bone(BONE.pupTail, tail), inHead(BONE.pupHead, h.flesh), ...h.lids.map((g, i) => inHead(BONE.pupLidL + i, [g])), ...wings])!,
    eyes: mergeGeometries([bright(inHead(BONE.pupHead, h.eyes), 1.15), inHead(BONE.pupEyes, h.slits)])!,
  };
}

/** The hatching (s): the egg rocks, the cap is pushed off, the sides open, the young one gets up, spreads its wings, looks out, then up at its mother; from `lasts` on it just lives there. `seen`: open enough to count. */
export const HATCH = { rock: 2.6, cap: [2.6, 3.9], sides: [3.1, 4.6], rise: [3.5, 5.8], wings: [5.2, 7.0], mother: 7.0, lasts: 11.5, seen: 3.4 } as const;
/** How far the mother bows to it at `h`: 0 to 1. */
export const bowAt = (h: number): number => ease(7.4, 8.8, h) * (1 - ease(9.9, 11.5, h));

/** Where a piece of shell comes to rest: a turn about its middle, then a move. */
interface Rest { readonly bone: number; readonly mid: P3; readonly turn: P3; readonly to: P3; readonly from: number; readonly till: number; readonly hop: number }
const REST: readonly Rest[] = [
  { bone: BONE.cap, mid: [0, 3.7, 0], turn: [0.5, 0.5, 2.35], to: [-1.75, -2.2, -0.75], from: HATCH.cap[0], till: HATCH.cap[1], hop: 0.5 },
  { bone: BONE.shellL, mid: [-0.95, 2.1, 0.5], turn: [-0.5, 0, 0.95], to: [-0.8, -1.25, -0.35], from: HATCH.sides[0], till: HATCH.sides[1] - 0.3, hop: 0 },
  { bone: BONE.shellR, mid: [0.95, 2.1, 0.5], turn: [0.5, 0, -0.95], to: [0.8, -1.25, -0.35], from: HATCH.sides[0] + 0.15, till: HATCH.sides[1] - 0.15, hop: 0 },
  { bone: BONE.shellB, mid: [0, 2.1, -1.1], turn: [0, -0.5, 0], to: [0, -0.95, -0.5], from: HATCH.sides[0] + 0.3, till: HATCH.sides[1], hop: 0 },
];
const FLOOR = 0.72;
const SEES = 9;
const LOOK = { yaw: 0.95, up: -0.5, down: 0.25, rate: 2.4 } as const;
/** From the young one's head to its mother's. */
const MOTHER = ((): { yaw: number; nod: number } => { const [x, y, z] = [HEAD.at[0], HEAD.at[1] - FLOOR - SIT.at[1], HEAD.at[2] - TOWER_Z]; return { yaw: Math.atan2(x, z), nod: -Math.atan2(y, Math.hypot(x, z)) }; })();
const [M, Q, E, S, T, ROOT] = [new Matrix4(), new Quaternion(), new Euler(0, 0, 0, 'YXZ'), new Vector3(), new Vector3(), new Matrix4()];
const UNSKULL = SKULL.clone().invert();
const LIDS = [-1, 1].map((s) => {
  const [a, u] = [new Vector3(s * LID_LINE.along[0], LID_LINE.along[1], LID_LINE.along[2] * SNOUT.k).normalize(), new Vector3(s * LID_LINE.up[0], LID_LINE.up[1], LID_LINE.up[2])];
  const n = a.clone().cross(u).normalize();
  const f = new Matrix4().makeBasis(a, n.clone().cross(a), n).setPosition(s * LID_LINE.at[0], LID_LINE.at[1], shy(LID_LINE.at[2]));
  return { on: SKULL.clone().multiply(f), off: f.clone().invert().multiply(UNSKULL) };
});

/** Moves the egg's pieces and the young one in the dragon's frame, on bones of her skeleton. */
export class Hatching {
  /** Seconds since the egg stirred: below 0 it waits, past `HATCH.lasts` all is done. */
  h: number;
  private yaw = 0;
  private nod = 0;

  constructor(hatched: boolean) {
    this.h = hatched ? HATCH.lasts : -1;
  }

  start(): void {
    if (this.h < 0) this.h = 0;
  }

  /** One frame at time `t`; `blink` shuts the lids (0 to 1), a child near by in the dragon's frame is looked at. */
  step(t: number, dt: number, kid: Kid, blink: number, bones: readonly Bone[]): void {
    if (this.h >= 0) this.h += dt;
    const h = this.h;
    const egg = bones[BONE.egg]!.matrixWorld;
    // It stirs now and then while it waits, then rocks in three swings, each wider.
    const beat = h < 0 ? 0.012 * Math.max(0, Math.sin(t * 0.9)) ** 8 : h < HATCH.rock ? 0.03 + 0.045 * Math.floor((h / HATCH.rock) * 3) : 0;
    const swing = h < 0 ? Math.sin(t * 17) : Math.sin((h / HATCH.rock) * 3 * 2 * Math.PI) * Math.sin(((h / HATCH.rock) * 3 % 1) * Math.PI);
    about(egg, [0, FLOOR, 0], 0, beat * swing * 0.5, beat * swing);
    for (const r of REST) {
      const k = ease(r.from, r.till, h) ** 1.3;
      about(M, r.mid, r.turn[0] * k, r.turn[1] * k, r.turn[2] * k);
      const e = M.elements;
      e[12]! += r.to[0] * k, e[13]! += r.to[1] * k + r.hop * Math.sin(Math.PI * k), e[14]! += r.to[2] * k;
      bones[r.bone]!.matrixWorld.multiplyMatrices(egg, M);
    }
    this.pose(t, dt, h, kid, blink, bones);
    for (let b = BONE.egg as number; b <= BONE.pupTail; b++) bones[b]!.matrixWorld.multiplyMatrices(AT, M.copy(bones[b]!.matrixWorld)).multiply(OFF);
  }

  private pose(t: number, dt: number, h: number, kid: Kid, blink: number, bones: readonly Bone[]): void {
    const up = ease(HATCH.rise[0], HATCH.rise[1], h);
    const open = ease(HATCH.wings[0], HATCH.wings[1], h);
    const breath = Math.sin(t * 1.9);
    // Where it looks: a child close by, else its mother and out of the door by turns.
    const [dx, dz] = [kid.x, kid.z - TOWER_Z];
    const far = Math.hypot(dx, dz);
    const child = kid.near && far < SEES && dz > -1.5 && h > HATCH.lasts;
    const [yaw, nod] = child ? [Math.atan2(dx, dz), Math.atan2(0.75, far) * 0.8]
      : h < HATCH.mother ? [0.25 * Math.sin((h - 5) * 2), 0.04]
      : h < HATCH.lasts || Math.floor(t / 7) % 3 === 0 ? [MOTHER.yaw, MOTHER.nod]
      : [[0.3, -0.12, 0.05][Math.floor(t / 7) % 3]!, 0];
    const k = 1 - Math.exp(-LOOK.rate * dt);
    this.yaw += (Math.min(LOOK.yaw, Math.max(-LOOK.yaw, yaw)) - this.yaw) * k;
    this.nod += (Math.min(LOOK.down, Math.max(LOOK.up, nod)) - this.nod) * k;

    const size = h < HATCH.cap[0] ? 0 : 0.6 + 0.4 * up;
    about(ROOT, [0, 0, 0], 0, 0.02 * breath * up, 0.05 * Math.sin(h * 5) * up * (1 - up) * 4 * (h < 99 ? 1 : 0), size);
    ROOT.elements[13]! += FLOOR - 0.5 * (1 - up);
    const put = (b: number, m: Matrix4): Matrix4 => bones[b]!.matrixWorld.multiplyMatrices(ROOT, m).multiply(DOWN);
    put(BONE.pup, about(M, [0, 0.6, 0], 0, 0, 0, 1 + 0.012 * breath));
    const head = bones[BONE.pupHead]!.matrixWorld;
    about(head, NECK, this.yaw * up, (this.nod + 0.015 * breath) * up + 0.75 * (1 - up), this.yaw * -0.12 * up);
    const shut = Math.max(0.12, blink, 1 - ease(4.6, 5.4, h));
    for (const i of [0, 1]) put(BONE.pupLidL + i, M.copy(head).multiply(LIDS[i]!.on).multiply(SC.makeScale(1, shut, 1)).multiply(LIDS[i]!.off));
    put(BONE.pupEyes, M.copy(head).multiply(SKULL).multiply(SC.makeTranslation(0.05 * Math.sin(this.yaw * 2), 0, 0)).multiply(UNSKULL));
    put(BONE.pupHead, M.copy(head));
    const beat = 0.05 * Math.sin(t * 1.3) + 0.12 * Math.max(0, Math.sin(t * 0.37)) ** 12 * Math.sin(t * 9);
    for (const s of [-1, 1]) put(s < 0 ? BONE.pupWingL : BONE.pupWingR, about(M, [s * WING[0], WING[1], WING[2]], s * (0.9 * (1 - open)), 0, s * (beat - 0.7 * (1 - open)), 0.3 + 0.7 * open));
    put(BONE.pupTail, about(M, TAIL, 0.1 * Math.sin(t * 0.8), 0, 0.04 * Math.sin(t * 1.1 + 1), 0.5 + 0.5 * up));
  }
}

const AT = new Matrix4().makeTranslation(0, 0, TOWER_Z);
const OFF = new Matrix4().makeTranslation(0, 0, -TOWER_Z);
/** The model stands on the nest's floor already. */
const DOWN = new Matrix4().makeTranslation(0, -FLOOR, 0);
const SC = new Matrix4();

/** Sets `m` to a turn (and scale) about the point `p`. */
export function about(m: Matrix4, p: readonly number[], yaw: number, nod: number, tilt: number, k = 1): Matrix4 {
  m.makeRotationFromQuaternion(Q.setFromEuler(E.set(nod, yaw, tilt)));
  if (k !== 1) m.scale(S.setScalar(k));
  T.set(p[0]!, p[1]!, p[2]!);
  S.copy(T).applyMatrix4(m);
  return m.setPosition(T.x - S.x, T.y - S.y, T.z - S.z);
}

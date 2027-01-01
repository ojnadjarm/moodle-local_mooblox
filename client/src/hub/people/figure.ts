import { Bone, BufferAttribute, DetachedBindMode, Matrix4, Skeleton, SkinnedMesh, Vector3, type BufferGeometry, type Material } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SKINNED_DEPTH } from '../../world/depth-materials';
import { join } from '../../world/loft';
import { limb } from '../../world/trades/bits';
import { cloth, face, hand, slab, upright, type P3 } from '../../world/trades/people';

/** The body of who works in the Lobby: a figure of the shop masters' family that walks, sits, bends and holds things. Feet at y 0, facing +z. */

/** Joint heights and lengths (m): the hip over the sole, shoulder and neck over the hip, half the shoulders, upper arm, forearm to the hand's middle, thigh, shin, ankle. */
export const BUILD = { hip: 1.12, shoulder: 0.8, neck: 0.9, wide: 0.39, arm: 0.46, fore: 0.46, leg: 0.17, thigh: 0.49, shin: 0.48, ankle: 0.15 } as const;

/** Where a pose keeps each number: the hip's place, the torso's lean and twist, the head's yaw and nod, hands and feet (x, y, z), the feet's pitch, and which way what each hand holds points. */
export const P = { hip: 0, lean: 3, twist: 4, yaw: 5, nod: 6, handL: 7, handR: 10, footL: 13, footR: 16, toeL: 19, toeR: 20, aimL: 21, aimR: 24 } as const;
export const POSE = 27;
export type Pose = Float32Array;

/** A pose as it is written: what it leaves out is as in standing. */
export type PoseSpec = { readonly [K in keyof typeof P]?: P3 | number };

const STAND: Readonly<Record<keyof typeof P, P3 | number>> = {
  hip: [0, BUILD.hip, 0], lean: 0, twist: 0, yaw: 0, nod: 0, handL: [-0.47, 1.05, 0.1], handR: [0.47, 1.05, 0.1],
  footL: [-0.18, 0, 0], footR: [0.18, 0, 0], toeL: 0, toeR: 0, aimL: [0, 1, 0], aimR: [0, 1, 0],
};

/** Writes `spec` over a standing figure into `out`. */
export function pose(spec: PoseSpec, out: Pose = new Float32Array(POSE)): Pose {
  for (const k of Object.keys(P) as (keyof typeof P)[]) {
    const v = spec[k] ?? STAND[k];
    if (typeof v === 'number') out[P[k]] = v;
    else out.set(v, P[k]);
  }
  return out;
}

/** One who works in the town, in pieces: each modelled round its joint, arms and legs hanging down from theirs; `tools` along +y from the grip. */
export interface Folk {
  readonly size: number;
  readonly torso: readonly BufferGeometry[];
  readonly head: readonly BufferGeometry[];
  /** Upper arm, forearm with its hand, thigh, shin, boot: the same for both sides. */
  readonly limbs: readonly [BufferGeometry, BufferGeometry, BufferGeometry, BufferGeometry, BufferGeometry];
  readonly tools: readonly (readonly BufferGeometry[])[];
}

/** The colours and the girth of a figure. */
export interface Dress {
  readonly skin: number;
  readonly hair: number;
  readonly top: Parameters<typeof upright>[1];
  readonly sleeve: number;
  readonly trousers: number;
  readonly boots: number;
  /** Half the width of chest and belly. */
  readonly chest?: number;
  readonly belly?: number;
  /** How far under the hip the jacket hangs. */
  readonly tail?: number;
  /** Heights the jacket changes colour at. */
  readonly seams?: readonly number[];
}

/** The [height, half width, half depth] `rings` with one more at every seam. */
function cut(rings: readonly P3[], seams: readonly number[]): P3[] {
  const out = [...rings];
  for (const y of seams) {
    const i = out.findIndex((r) => r[0] > y);
    const [a, b] = [out[i - 1]!, out[i]!];
    const k = (y - a[0]) / (b[0] - a[0]);
    if (k > 0.02) out.splice(i, 0, [y, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]);
  }
  return out;
}

/** A dressed figure without a hat: torso, head with its face, arms and legs. */
export function figure(d: Dress): Pick<Folk, 'limbs'> & { torso: BufferGeometry[]; head: BufferGeometry[] } {
  const { chest = 0.36, belly = 0.34, tail = 0.16, seams = [] } = d;
  const { arm, fore, thigh, shin, ankle } = BUILD;
  return {
    torso: [cloth(upright(cut([[-tail, belly * 1.06, 0.29], [0.12, belly, 0.27 + (belly - 0.34) * 0.9], [0.45, (belly + chest) / 2, 0.26 + (belly - 0.34) * 0.5], [0.8, chest, 0.25], [0.92, 0.2, 0.17]], seams), d.top))],
    head: [upright([[0, 0.32, 0.32], [0.12, 0.38, 0.36], [0.72, 0.38, 0.36]], d.skin, 0.18), slab(0.82, 0.4, 0.5, d.hair, 0, 0.36, -0.18), ...face(0.38, 0.36, 0.17, d.hair, 0.19), slab(0.13, 0.11, 0.1, d.skin, 0, 0.2, 0.37)],
    limbs: [
      cloth(limb([[0, 0.05, 0, 0.13], [0, -arm, 0, 0.115]], d.sleeve, 6)),
      join([cloth(limb([[0, 0.06, 0, 0.12], [0, -0.16, 0, 0.125]], d.sleeve, 6)), limb([[0, -0.14, 0, 0.085], [0, -fore + 0.05, 0, 0.08]], d.skin, 5), hand([0, -fore, 0], 0.1, d.skin)]),
      cloth(limb([[0, 0.05, 0, 0.17], [0, -thigh - 0.03, 0, 0.15]], d.trousers, 6)),
      cloth(limb([[0, 0.05, 0, 0.15], [0, -shin, 0, 0.13]], d.trousers, 6)),
      join([slab(0.3, 0.22, 0.34, d.boots, 0, -ankle + 0.06, 0), slab(0.32, 0.14, 0.52, d.boots, 0, -ankle, 0.08, 0.92)]),
    ],
  };
}

const [T, H, V, W, U, X, Y, Z] = [new Matrix4(), new Matrix4(), new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3()];
const [ROOT, END] = [new Vector3(), new Vector3()];
const BONE = { torso: 0, head: 1, armL: 2, foreL: 3, armR: 4, foreR: 5, thighL: 6, shinL: 7, footL: 8, thighR: 9, shinR: 10, footR: 11, tools: 12 } as const;

/** Has `m` stand at `at` with its y along `up` and its z as near to `front` as that allows. */
function frame(m: Matrix4, at: Vector3, up: Vector3, front: Vector3): Matrix4 {
  Y.copy(up).normalize();
  Z.copy(front).addScaledVector(Y, -front.dot(Y));
  if (Z.lengthSq() < 1e-6) Z.set(0, 0, 1).addScaledVector(Y, -Y.z).lengthSq() < 1e-6 && Z.set(1, 0, 0);
  X.crossVectors(Y, Z.normalize());
  return m.makeBasis(X, Y, Z).setPosition(at);
}

/** One figure as one draw: posed by where its hands and feet go, elbows and knees find their own place. */
export class FolkRig {
  readonly mesh: SkinnedMesh;
  private readonly bones: readonly Bone[];

  constructor(material: Material, folk: Folk, shadow: boolean) {
    const [upper, lower, thigh, shin, boot] = folk.limbs;
    const parts = [join(folk.torso), join(folk.head), upper, lower, upper.clone(), lower.clone(), thigh, shin, boot, thigh.clone(), shin.clone(), boot.clone(), ...folk.tools.map(join)];
    this.bones = parts.map(() => new Bone());
    parts.forEach((g, i) => {
      const n = g.getAttribute('position').count * 4;
      g.setAttribute('skinIndex', new BufferAttribute(Uint16Array.from({ length: n }, (_, k) => (k % 4 ? 0 : i)), 4));
      g.setAttribute('skinWeight', new BufferAttribute(Float32Array.from({ length: n }, (_, k) => (k % 4 ? 0 : 1)), 4));
    });
    this.mesh = new SkinnedMesh(mergeGeometries(parts)!, material);
    for (const g of parts) g.dispose();
    this.mesh.name = 'townsfolk';
    this.mesh.bindMode = DetachedBindMode;
    this.mesh.bind(new Skeleton([...this.bones], parts.map(() => new Matrix4())), new Matrix4());
    this.mesh.customDepthMaterial = SKINNED_DEPTH;
    this.mesh.castShadow = shadow;
    this.mesh.receiveShadow = true;
    // The mover shows it only in view.
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
  }

  put(x: number, y: number, z: number, yaw: number, size: number): void {
    this.mesh.position.set(x, y, z);
    this.mesh.rotation.y = yaw;
    this.mesh.scale.setScalar(size);
    this.mesh.updateMatrix();
  }

  /** Takes pose `p`; the tools follow with `hold`. */
  take(p: Pose): void {
    const b = this.bones;
    const { shoulder, neck, wide, arm, fore, leg, thigh, shin, ankle } = BUILD;
    T.makeRotationY(p[P.twist]!).multiply(H.makeRotationX(p[P.lean]!)).setPosition(p[P.hip]!, p[P.hip + 1]!, p[P.hip + 2]!);
    b[BONE.torso]!.matrixWorld.copy(T);
    V.set(0, neck, 0).applyMatrix4(T);
    b[BONE.head]!.matrixWorld.makeRotationY(p[P.yaw]! + p[P.twist]! * 0.6).multiply(H.makeRotationX(p[P.nod]!)).setPosition(V);
    for (const s of [0, 1]) {
      const side = s ? 1 : -1;
      ROOT.set(side * wide, shoulder, 0).applyMatrix4(T);
      this.bend(BONE.armL + s * 2, ROOT, END.fromArray(p, P.handL + s * 3), arm, fore, V.set(side * 0.75, -0.5, -0.6), -1);
      const [foot, hip] = [P.footL + s * 3, BONE.thighL + s * 3];
      ROOT.set(side * leg, 0, 0).applyAxisAngle(U.set(0, 1, 0), p[P.twist]! * 0.3).add(W.fromArray(p, P.hip));
      END.fromArray(p, foot).setY(p[foot + 1]! + ankle);
      this.bend(hip, ROOT, END, thigh, shin, V.set(side * 0.12, 0.1, 1), 1);
      b[hip + 2]!.matrixWorld.makeRotationX(p[P.toeL + s]!).setPosition(END);
    }
  }

  /** Two bones from `a` towards `c`, the joint between them out to `pole`; `c` comes back as where the end really is. */
  private bend(i: number, a: Vector3, c: Vector3, l1: number, l2: number, pole: Vector3, face: number): void {
    const along = W.subVectors(c, a);
    const d = Math.min(Math.max(along.length(), 0.12), (l1 + l2) * 0.999);
    along.normalize();
    c.copy(a).addScaledVector(along, d);
    const k = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
    pole.addScaledVector(along, -pole.dot(along)).normalize();
    const mid = U.copy(a).addScaledVector(along, k).addScaledVector(pole, Math.sqrt(Math.max(0, l1 * l1 - k * k)));
    pole.multiplyScalar(face);
    frame(this.bones[i]!.matrixWorld, a, along.subVectors(a, mid), pole);
    frame(this.bones[i + 1]!.matrixWorld, mid, along.subVectors(mid, c), pole);
  }

  /** Where hand `s` (0, 1) is now. */
  hand(s: number, out: Vector3): Vector3 {
    return out.set(0, -BUILD.fore, 0).applyMatrix4(this.bones[BONE.foreL + s * 2]!.matrixWorld);
  }

  /** Puts tool `k` into hand `s`, pointing as pose `p` says, `size` big (0: put away). */
  hold(k: number, s: number, p: Pose, size: number): void {
    const m = this.tool(k);
    if (size < 0.01) return void m.makeScale(0, 0, 0);
    frame(m, this.hand(s, V), W.fromArray(p, P.aimL + s * 3), U.set(0, 0, 1)).scale(W.setScalar(size));
  }

  /** The head's own place. */
  get head(): Matrix4 {
    return this.bones[BONE.head]!.matrixWorld;
  }

  /** The place of tool `k`, in the figure's own space. */
  tool(k: number): Matrix4 {
    return this.bones[BONE.tools + k]!.matrixWorld;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.skeleton.dispose();
  }
}

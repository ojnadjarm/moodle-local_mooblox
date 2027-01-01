import { Bone, BufferAttribute, DetachedBindMode, Euler, Matrix4, Quaternion, Skeleton, SkinnedMesh, Vector3, type BufferGeometry, type Material } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SKINNED_DEPTH } from '../depth-materials';

export type P3 = readonly [number, number, number];

/** The joints of every small animal. `armL`..`legR`: a beast's legs, an owl's wings near and far, a whale's flippers; `earL`, `earR`: ears, or a young dragon's wings. */
export const J = { body: 0, rump: 1, head: 2, eyes: 3, armL: 4, armR: 5, legL: 6, legR: 7, tail: 8, tip: 9, earL: 10, earR: 11 } as const;
export type Joint = keyof typeof J;
export const JOINTS = 12;

/** One joint's turn: yaw, nod (+: nose down, a leg back, a tail up), tilt (rad), and its stretch along y (eyes shut, legs drawn in). */
export type Turn = readonly [number, number, number, number?];
/** A pose as it is written: how far the body sinks (m), its nod and roll, and every joint that is not at rest; `L` and `R` of `arms`, `legs` and `ears` alike, mirrored. */
export type PoseSpec = { readonly y?: number; readonly nod?: number; readonly roll?: number } & { readonly [K in Joint | 'arms' | 'legs' | 'ears']?: Turn };
/** A pose as it is blended: y, nod, roll, then four numbers a joint. */
export type Pose = Float32Array;
export const POSE = 3 + JOINTS * 4;

export function pose(spec: PoseSpec): Pose {
  const p = new Float32Array(POSE);
  for (let j = 0; j < JOINTS; j++) p[3 + j * 4 + 3] = 1;
  p[0] = spec.y ?? 0, p[1] = spec.nod ?? 0, p[2] = spec.roll ?? 0;
  const put = (j: number, t: Turn, side: number): void => p.set([t[0] * side, t[1], t[2] * side, t[3] ?? 1], 3 + j * 4);
  for (const [both, l] of [['arms', J.armL], ['legs', J.legL], ['ears', J.earL]] as const) if (spec[both]) put(l, spec[both], 1), put(l + 1, spec[both], -1);
  for (const k of Object.keys(J) as Joint[]) if (spec[k]) put(J[k], spec[k], 1);
  return p;
}

/** A piece of an animal and the joint it moves with, or the two it bends between: the share of the second at a point. */
export interface Flesh {
  readonly g: BufferGeometry;
  readonly j: number;
  readonly to?: number;
  readonly bend?: (p: Vector3) => number;
}

/** What an animal is made of: its flesh standing at rest on y 0 facing +z, where each joint turns and what it hangs on, and the small things it plays with. */
export interface Body {
  readonly flesh: readonly Flesh[];
  readonly at: Readonly<Record<Joint, P3>>;
  readonly on: Readonly<Partial<Record<Joint, Joint>>>;
  /** Each modelled round its own middle; hidden until a game brings it out. */
  readonly toys: readonly BufferGeometry[];
}

const V = new Vector3();
/** Gives every vertex of `g` its bones: `a`, and `b` by `bend`'s share. */
function weigh(g: BufferGeometry, a: number, b = a, bend?: (p: Vector3) => number): BufferGeometry {
  const pos = g.getAttribute('position');
  const index = new Uint16Array(pos.count * 4);
  const weight = new Float32Array(pos.count * 4);
  for (let i = 0; i < pos.count; i++) {
    const k = bend ? Math.min(1, Math.max(0, bend(V.fromBufferAttribute(pos, i)))) : 0;
    index.set([a, b], i * 4);
    weight.set([1 - k, k], i * 4);
  }
  g.setAttribute('skinIndex', new BufferAttribute(index, 4));
  g.setAttribute('skinWeight', new BufferAttribute(weight, 4));
  return g;
}

const [E, Q, M, N] = [new Euler(0, 0, 0, 'YXZ'), new Quaternion(), new Matrix4(), new Matrix4()];
const ONE = new Vector3(1, 1, 1);
const S = new Vector3();

/** Sets `m` to a turn and stretch about `p`. */
function turned(m: Matrix4, p: P3, yaw: number, nod: number, tilt: number, k: number): Matrix4 {
  m.compose(V.set(0, 0, 0), Q.setFromEuler(E.set(nod, yaw, tilt)), S.set(1, k, 1));
  V.set(-p[0], -p[1], -p[2]).applyMatrix4(m);
  return m.setPosition(p[0] + V.x, p[1] + V.y, p[2] + V.z);
}

/** A whole family as one draw: `count` animals of one body and their toys, posed in the den's own space. */
export class FamilyRig {
  readonly mesh: SkinnedMesh;
  private readonly bones: readonly Bone[];
  private readonly order: readonly number[];
  private readonly parent: readonly number[];
  private readonly pivots: readonly P3[];

  constructor(material: Material, body: Body, private readonly count: number) {
    const names = Object.keys(J) as Joint[];
    this.pivots = names.map((n) => body.at[n]);
    this.parent = names.map((n) => (n === 'body' ? -1 : J[body.on[n] ?? 'body']));
    const depth = (j: number): number => (j < 0 ? -1 : 1 + depth(this.parent[j]!));
    this.order = names.map((_, j) => j).sort((a, b) => depth(a) - depth(b));
    const parts: BufferGeometry[] = [];
    for (let i = 0; i < count; i++) for (const f of body.flesh) parts.push(weigh(f.g.clone(), i * JOINTS + f.j, i * JOINTS + (f.to ?? f.j), f.bend));
    body.toys.forEach((g, k) => parts.push(weigh(g.clone(), count * JOINTS + k)));
    this.bones = Array.from({ length: count * JOINTS + body.toys.length }, () => new Bone());
    this.mesh = new SkinnedMesh(mergeGeometries(parts)!, material);
    this.mesh.name = 'fauna';
    this.mesh.bindMode = DetachedBindMode;
    this.mesh.bind(new Skeleton([...this.bones], this.bones.map(() => new Matrix4())), new Matrix4());
    this.mesh.customDepthMaterial = SKINNED_DEPTH;
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    // The mover shows it only in view.
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    body.toys.forEach((_, k) => this.toy(k, 0, 0, 0, 0, 0, 0, 0));
  }

  /** Puts animal `i` at (x, y, z), looking along `yaw`, `size` big, in pose `p`. */
  put(i: number, x: number, y: number, z: number, yaw: number, size: number, p: Pose): void {
    const b = i * JOINTS;
    for (const j of this.order) {
      const o = 3 + j * 4;
      const m = this.bones[b + j]!.matrixWorld;
      turned(j ? N : m, this.pivots[j]!, p[o]!, p[o + 1]!, p[o + 2]!, p[o + 3]!);
      if (j) m.multiplyMatrices(this.bones[b + this.parent[j]!]!.matrixWorld, N);
      else {
        N.compose(V.set(x, y + p[0]! * size, z), Q.setFromEuler(E.set(0, yaw, 0)), S.setScalar(size));
        N.multiply(turned(M, this.pivots[0]!, 0, p[1]!, p[2]!, 1));
        m.premultiply(N);
      }
    }
  }

  /** Puts toy `k` at (x, y, z), turned and `size` big (0: put away). */
  toy(k: number, x: number, y: number, z: number, yaw: number, nod: number, tilt: number, size: number): void {
    this.bones[this.count * JOINTS + k]!.matrixWorld.compose(V.set(x, y, z), Q.setFromEuler(E.set(nod, yaw, tilt)), S.copy(ONE).multiplyScalar(size));
  }

  /** Where point `p` of joint `j` of animal `i` is now, in the den's space. */
  point(i: number, j: number, p: Vector3): Vector3 {
    return p.applyMatrix4(this.bones[i * JOINTS + j]!.matrixWorld);
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.skeleton.dispose();
  }
}

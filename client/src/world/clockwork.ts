import { Bone, BufferAttribute, DetachedBindMode, Euler, Matrix4, Quaternion, Skeleton, SkinnedMesh, Vector3, type BufferGeometry, type Material } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Sign } from './climate';
import { PropColour } from './props/prop-shapes';

export const BRASS = { hi: 0xf0b843, mid: 0xd9a441, lo: 0xa8742c } as const;
export const INK = 0x2b2f3a;
export const LIT = PropColour.lamp;

/** A building with moving parts, or the Lobby's three as one: where it stands. */
export interface WorksSpot {
  readonly kind: 'timekeeper' | 'spyglass' | 'music' | 'harbour' | 'yard' | 'tailor' | 'ship' | 'machine';
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
}

/** One moving part, modelled round the point it turns about; `rest` puts it in its building. */
export interface Part {
  readonly geometry: BufferGeometry;
  readonly rest: Matrix4;
}

/** What moves the parts of one building at time `t` (s). */
export type Drive = (rig: Rig, t: number, dt: number, works: HomeWorks) => void;

const M = new Matrix4();
const E = new Euler(0, 0, 0, 'YXZ');
const Q = new Quaternion();
const V = new Vector3();
const S = new Vector3();
const UP = new Vector3(0, 1, 0);

/** The player as a building's moving parts see it: whether there is one, and where in the building's own space. */
export interface Kid {
  near: boolean;
  x: number;
  z: number;
}

/** The moving parts of one building as one draw: a bone each, posed in the building's own space. */
export class Rig {
  readonly mesh: SkinnedMesh;
  private readonly bones: readonly Bone[];

  constructor(material: Material, private readonly parts: readonly Part[], at: Omit<WorksSpot, 'kind'>) {
    this.bones = parts.map(() => new Bone());
    const geometry = mergeGeometries(parts.map(({ geometry: g }, i) => {
      const n = g.getAttribute('position').count * 4;
      g.setAttribute('skinIndex', new BufferAttribute(new Uint16Array(n).map((_, k) => (k % 4 ? 0 : i)), 4));
      g.setAttribute('skinWeight', new BufferAttribute(new Float32Array(n).map((_, k) => (k % 4 ? 0 : 1)), 4));
      return g;
    }))!;
    this.mesh = new SkinnedMesh(geometry, material);
    this.mesh.name = 'clockwork';
    this.mesh.bindMode = DetachedBindMode;
    this.mesh.bind(new Skeleton([...this.bones], parts.map(() => new Matrix4())), new Matrix4());
    this.mesh.receiveShadow = true;
    // The mover shows it only in view.
    this.mesh.frustumCulled = false;
    this.mesh.position.set(at.x, at.y, at.z);
    this.mesh.rotation.y = at.yaw;
    this.mesh.updateMatrix();
    this.mesh.matrixAutoUpdate = false;
    parts.forEach((p, i) => this.bones[i]!.matrixWorld.copy(p.rest));
  }

  /** Turns part `i` to `a` rad about its own axis. */
  turn(i: number, axis: 'X' | 'Y' | 'Z', a: number): void {
    this.bones[i]!.matrixWorld.multiplyMatrices(this.parts[i]!.rest, M[`makeRotation${axis}`](a));
  }

  /** Slides part `i` to `d` m along its own y. */
  slide(i: number, d: number): void {
    this.bones[i]!.matrixWorld.multiplyMatrices(this.parts[i]!.rest, M.makeTranslation(0, d, 0));
  }

  /** Turns part `i` by `yaw`, `nod` and `tilt` (rad) about its own point, `on` m further along its own z. */
  pose(i: number, yaw: number, nod: number, tilt: number, on = 0): void {
    this.spin(i, Q.setFromEuler(E.set(nod, yaw, tilt)), on);
  }

  /** Turns part `i` by `q` about its own point. */
  spin(i: number, q: Quaternion, on = 0): void {
    this.bones[i]!.matrixWorld.multiplyMatrices(this.parts[i]!.rest, M.makeRotationFromQuaternion(q).setPosition(0, 0, on));
  }

  /** Moves `p`, a point of part `i`, to where it is now in the building's space. */
  point(i: number, p: Vector3): void {
    p.applyMatrix4(this.bones[i]!.matrixWorld);
  }

  /** Stretches part `i`, modelled from its origin 1 m up, from `a` to `b` in the building's space. */
  stretch(i: number, a: Vector3, b: Vector3): void {
    const d = Math.max(1e-3, V.subVectors(b, a).length());
    this.bones[i]!.matrixWorld.compose(a, Q.setFromUnitVectors(UP, V.divideScalar(d)), S.set(1, d, 1));
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.skeleton.dispose();
  }
}

/** Seconds from the call to the bell's first stroke: the activity's own jingle goes first. */
const LEAD = 1.6;
/** Seconds between strokes, as in the sound, and until the bell hangs still again. */
export const STROKE = 1.3;
const RING = 9;

/** What the buildings share with the rest of the game: the bell, whether music plays, where the player is, and the weather that comes next. */
export class HomeWorks {
  readonly kid: Kid = { near: false, x: 0, z: 0 };
  /** Whether the record has music to turn to. */
  playing = false;
  /** What the weather does next. */
  forecast: () => Sign = () => 'fair';
  /** Something is stuck in the Timekeeper's works: how hard they push against it now (0..1), and how far (rad) hands have turned his setting wheel. */
  readonly jam = { k: 0, turned: 0 };
  /** Seconds since the bell began to ring; past `RING` it hangs still. */
  age = Infinity;
  /** The bell's voice, once per ringing. */
  onRing: (() => void) | null = null;
  /** Whether the bell can be heard yet (a page is silent until the first click or key). */
  ready: () => boolean = () => true;
  private wait = Infinity;

  /** Has the bell ring soon. */
  call(): void {
    this.wait = LEAD;
  }

  step(dt: number): void {
    this.age += dt;
    if (this.wait === Infinity || (this.wait -= dt) > 0 || !this.ready()) return;
    this.wait = Infinity;
    this.age = 0;
    this.onRing?.();
  }

  /** The bell's swing now (rad), `late` s behind for what hangs in it. */
  swing(late = 0): number {
    const t = this.age - late;
    return t > 0 && t < RING ? 0.5 * Math.min(1, t * 3) * Math.exp(-Math.max(0, t - 2 * STROKE) / 1.6) * (1 - t / RING) * Math.sin((Math.PI * t) / STROKE) : 0;
  }
}

/** How many times something done once every `every` s, `take` s long, is done by time `t`: whole numbers at rest, eased between. */
export function nowAndThen(t: number, every: number, take: number): number {
  const n = Math.floor(t / every);
  const k = Math.min(1, (t - n * every) / take);
  return n + k * k * (3 - 2 * k);
}

/** The clock hands' angles (rad, clockwise) at `ms` of the child's own day. */
export function handsAt(ms: number): { hour: number; minute: number } {
  const h = ms / 3_600_000;
  return { hour: ((h % 12) / 12) * 2 * Math.PI, minute: (h % 1) * 2 * Math.PI };
}

/** Milliseconds since midnight where the child is. */
export function dayTime(now: Date): number {
  return ((now.getHours() * 60 + now.getMinutes()) * 60 + now.getSeconds()) * 1000 + now.getMilliseconds();
}

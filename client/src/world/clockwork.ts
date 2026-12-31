import { Bone, BufferAttribute, DetachedBindMode, Matrix4, Skeleton, SkinnedMesh, type BufferGeometry, type Material } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { WeatherKind } from '../sea/weather-plan';
import { PropColour } from './props/prop-shapes';

export const BRASS = { hi: 0xf0b843, mid: 0xd9a441, lo: 0xa8742c } as const;
export const INK = 0x2b2f3a;
export const LIT = PropColour.lamp;

/** A building with moving parts, or the Lobby's three as one: where it stands. */
export interface WorksSpot {
  readonly kind: 'timekeeper' | 'spyglass' | 'music' | 'harbour';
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

/** What the buildings share with the rest of the game: the bell, whether music plays, and the weather that comes next. */
export class HomeWorks {
  /** Whether the record has music to turn to. */
  playing = false;
  /** The sky's next mood. */
  forecast: () => WeatherKind = () => 'rays';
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

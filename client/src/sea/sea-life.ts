import type { Island } from '../world/coast';
import { InstancedBufferAttribute, InstancedMesh, Object3D, type BufferGeometry, type Camera, type Color, type Material } from 'three';
import type { SfxId } from '../audio/sounds';
import type { Section, WorldData } from '../domain/types';
import type { QualityTier } from '../perf/quality';
import type { MaterialKit } from '../world/material-kit';
import { tideDrop } from '../world/tide-level';
import type { BoatState } from './boat-motion';
import type { Pacer } from './pacer';

/** What a sea find means to the course: the activity, section or reward key it stands for. */
export interface SeaPayload {
  readonly cmid?: number;
  readonly sectionId?: number;
  readonly key?: string;
}

/** Everything that happens at sea, for the HUD, sounds, the journal and (later) the rewards gateway. */
export type SeaEvent =
  | { readonly kind: 'pickup'; readonly what: 'star' | 'chest' | 'bottle' | 'pearl' | 'page'; readonly x: number; readonly z: number; readonly payload: SeaPayload; readonly find?: number }
  | { readonly kind: 'spot'; readonly what: string; readonly x: number; readonly z: number }
  | { readonly kind: 'catch'; readonly fish: string; readonly size: number }
  | { readonly kind: 'arrive'; readonly island: number; readonly first: boolean }
  | { readonly kind: 'light'; readonly island: number; readonly payload: SeaPayload };

/** The sea's event bus: systems emit, the scene listens. */
export class SeaEvents {
  private readonly listeners = new Set<(e: SeaEvent) => void>();

  on(listener: (e: SeaEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  emit(e: SeaEvent): void {
    for (const l of this.listeners) l(e);
  }
}

/** One island as the sea sees it: its circle, its section and how alive its waters are (0-4). */
export interface SeaIsland extends Island {
  readonly index: number;
  readonly section: Section | null;
  readonly bloom: number;
  readonly awake: boolean;
}

/** Read-only view of the sea each frame. */
export interface SeaContext {
  readonly boat: Readonly<BoatState>;
  readonly afloat: boolean;
  readonly time: number;
  readonly camera: Camera;
  readonly world: WorldData;
  readonly islands: readonly SeaIsland[];
  /** Island holding the next step (the Guide's pick), or null when everything is done. */
  readonly next: number | null;
  /** True close to a dock: no new surprise starts (the hidden load has the stage). */
  readonly quiet: boolean;
  sees(x: number, z: number): boolean;
}

/** What a system gets at construction: materials, the scene, the tier, effects and the bus. */
export interface SeaEnv {
  readonly kit: MaterialKit;
  readonly tier: QualityTier;
  readonly events: SeaEvents;
  /** Spaces the sea's moments (dolphins, surprises): ask before starting one. */
  readonly pacer: Pacer;
  add(o: Object3D): void;
  splash(x: number, y: number, z: number, n: number, strength: number): void;
  sparkle(x: number, y: number, z: number): void;
  play(id: SfxId, at?: { readonly x: number; readonly z: number }): void;
}

/** A plug-in at sea: one creature, event or game. */
export interface SeaSystem {
  update(ctx: SeaContext, dt: number): void;
  dispose(): void;
}

/** Per-tier count: low, medium, high, xhigh. */
export type TierCount = readonly [number, number, number, number];

export function tierCount(c: TierCount, tier: QualityTier): number {
  return c[['low', 'medium', 'high', 'xhigh'].indexOf(tier)] ?? c[1];
}

/** A fixed pool of instances in one draw; `commit` sends the slots that show, and a pool with none is not drawn. */
export class Herd {
  readonly mesh: InstancedMesh;
  private readonly o = new Object3D();
  private readonly slots: Float32Array;
  private readonly shown: Uint8Array;
  private tints: Float32Array | null = null;
  /** Drawn once even when empty: that links its shader while the world loads. */
  private drawn = false;

  constructor(geometry: BufferGeometry, material: Material, readonly size: number) {
    this.mesh = new InstancedMesh(geometry, material, Math.max(1, size));
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.count = 0;
    this.mesh.onAfterRender = () => {
      this.drawn = true;
    };
    this.slots = new Float32Array(Math.max(1, size) * 16);
    this.shown = new Uint8Array(Math.max(1, size));
  }

  set(i: number, x: number, y: number, z: number, yaw: number, pitch = 0, roll = 0, sx = 1, sy = sx, sz = sx): void {
    const o = this.o;
    o.position.set(x, y - tideDrop(x, z), z);
    o.rotation.set(pitch, yaw, roll, 'YXZ');
    o.scale.set(sx, sy, sz);
    o.updateMatrix();
    o.matrix.toArray(this.slots, i * 16);
    this.shown[i] = sx === 0 ? 0 : 1;
  }

  /** Gives slot `i` a colour of its own; every slot of the herd needs one, before it is first drawn. */
  tint(i: number, colour: Color): void {
    this.tints ??= new Float32Array(this.shown.length * 3);
    this.mesh.instanceColor ??= new InstancedBufferAttribute(new Float32Array(this.shown.length * 3), 3);
    colour.toArray(this.tints, i * 3);
  }

  hide(i: number): void {
    this.shown[i] = 0;
  }

  commit(): void {
    const { mesh, slots, tints } = this;
    const to = mesh.instanceMatrix.array;
    let n = 0;
    for (let i = 0; i < this.shown.length; i++) {
      if (!this.shown[i]) continue;
      for (let k = 0; k < 16; k++) to[n * 16 + k] = slots[i * 16 + k]!;
      if (tints) for (let k = 0; k < 3; k++) mesh.instanceColor!.array[n * 3 + k] = tints[i * 3 + k]!;
      n++;
    }
    mesh.count = n;
    mesh.visible = n > 0 || !this.drawn;
    mesh.instanceMatrix.needsUpdate = true;
    if (tints) mesh.instanceColor!.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.dispose();
  }
}

/** A spot `ahead` m in front of the boat, `side` m to its right. */
export function besideBoat(b: Readonly<Pick<BoatState, 'x' | 'z' | 'yaw'>>, ahead: number, side: number): { x: number; z: number } {
  const s = Math.sin(b.yaw);
  const c = Math.cos(b.yaw);
  return { x: b.x + s * ahead - c * side, z: b.z + c * ahead + s * side };
}

/** Whether a point lies over open water: past every island rim by `margin`. */
export function openWater(islands: readonly { x: number; z: number; radius: number }[], x: number, z: number, margin: number): boolean {
  return islands.every((c) => Math.hypot(x - c.x, z - c.z) > c.radius + margin);
}

/** How alive an island's waters are: 0 (nothing done) to 4 (all done); a section with nothing tracked sits at 2. */
export function bloomLevel(done: number, tracked: number): number {
  if (tracked === 0) return 2;
  return Math.round((4 * done) / tracked);
}

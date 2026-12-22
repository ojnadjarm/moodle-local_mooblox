import { MeshLambertMaterial, Vector3, type Object3D } from 'three';
import { skyTint } from '../hub/rainbow-arch-art';
import { WATER_Y } from '../world/dressing';
import type { Isle, Sector } from './far-isles-plan';
import { farGeometry, type FarKind } from './far-shapes';
import { Herd, type SeaContext, type SeaSystem } from './sea-life';

/** Metres over the water the feet melt into the far sea. */
const FEET = 3.5;

/** What keeps the isles out of the way: the hub's course arc, and the yaw from the ring centre to a raised placeholder. */
export interface FarClear {
  readonly arc: Sector | null;
  readonly raised: { readonly x: number; readonly z: number } | null;
}

/** One thing on the horizon: where it stands on the ring (yaw in degrees), how far, how large, its turn towards the eye. */
interface Far { readonly kind: FarKind; readonly yaw: number; readonly distance: number; readonly scale: number; readonly turn: number; readonly y?: number }

/** Sights in front, one every 22.5 degrees, no kind twice within a view; ridges behind them, balloons between. */
const SIGHTS: readonly FarKind[] = ['crystals', 'stacks', 'volcano', 'floating', 'turtle', 'tree', 'citadel', 'reader'];
const PLAN: readonly Far[] = [
  ...Array.from({ length: 16 }, (_, i): Far => ({
    kind: SIGHTS[(i * 3 + (i > 7 ? 1 : 0)) % 8]!, yaw: ((i + 8) % 16) * 22.5 + ((i * 7) % 5) - 5, distance: 380 + ((i * 53) % 90), scale: 0.86 + ((i * 37) % 30) / 100, turn: 0.35 - ((i * 29) % 14) / 20,
  })),
  ...Array.from({ length: 7 }, (_, i): Far => ({ kind: 'range', yaw: i * 51.4 + 12, distance: 640, scale: 0.95 + (i % 3) * 0.18, turn: ((i % 2) - 0.5) * 0.3 })),
  ...Array.from({ length: 6 }, (_, i): Far => ({ kind: 'balloon', yaw: i * 60 + 34 - (i % 2) * 16, distance: 300 + (i % 3) * 30, scale: 0.9 + (i % 3) * 0.2, turn: i, y: 44 + (i % 3) * 13 })),
];
/** Haze per kind: ridges melt most. */
const hazeOf = (k: FarKind): number => (k === 'range' ? 0.74 : k === 'balloon' ? 0.25 : k === 'reader' ? 0.32 : 0.42);
/** Half the width (m) of each kind, kept clear of a course's arch with it. */
const halfOf = (k: FarKind): number => (k === 'range' ? 150 : k === 'balloon' ? 8 : 50);

/**
 * The horizon (D22): sights, ridges and balloons on rings round the boat (round the eye on foot), so they never come nearer;
 * one instanced mesh per kind, tinted by the sky behind, unfogged and depth-tested so anything real covers them. Scenery only:
 * no pick, no solid, no name. The ones `clear` says stand in the way of a course are lowered into the sea.
 */
export class FarIsles implements SeaSystem {
  private readonly herds = new Map<FarKind, { herd: Herd; items: { far: Far; id: number; slot: number }[]; material: MeshLambertMaterial }>();
  private readonly eye = new Vector3();
  private shown: readonly number[] = [];
  private time = 0;

  constructor(
    add: (o: Object3D) => void,
    readonly isles: readonly Isle[],
    private readonly clear: (from: { x: number; z: number }) => FarClear,
  ) {
    PLAN.forEach((far, id) => {
      const kind = this.herds.get(far.kind);
      if (kind) kind.items.push({ far, id, slot: kind.items.length });
      else this.herds.set(far.kind, { items: [{ far, id, slot: 0 }], herd: null as unknown as Herd, material: null as unknown as MeshLambertMaterial });
    });
    for (const [kind, h] of this.herds) {
      h.material = new MeshLambertMaterial({ vertexColors: true, flatShading: true, fog: false });
      const haze = hazeOf(kind);
      h.material.onBeforeCompile = (shader) =>
        skyTint(shader, haze, kind === 'balloon' ? '' : `gl_FragColor.rgb = mix(gl_FragColor.rgb, linearToOutputTexel(vec4(pow(skyColour(normalize(toSpot)), vec3(2.2)), 1.0)).rgb, 1.0 - smoothstep(${WATER_Y.toFixed(1)}, ${(WATER_Y + FEET).toFixed(1)}, vSpot.y));`);
      h.material.customProgramCacheKey = () => `far-${kind}`;
      h.herd = new Herd(farGeometry(kind), h.material, h.items.length);
      h.herd.mesh.name = `far-${kind}`;
      h.herd.mesh.raycast = () => undefined;
      add(h.herd.mesh);
    }
  }

  /** One of the meshes (probes). */
  get mesh() {
    return this.herds.get('reader')!.herd.mesh;
  }

  /** What stands now, by id (probes). */
  get standing(): readonly number[] {
    return this.shown;
  }

  update(ctx: SeaContext, dt: number): void {
    this.time += dt;
    const from = ctx.afloat ? ctx.boat : ctx.camera.getWorldPosition(this.eye);
    const c = this.clear(from);
    const raised = c.raised ? Math.atan2(c.raised.x - from.x, c.raised.z - from.z) : null;
    const shown: number[] = [];
    for (const { herd, items } of this.herds.values()) {
      for (const { far, id, slot } of items) {
        const yaw = (far.yaw * Math.PI) / 180;
        const half = Math.atan2(halfOf(far.kind) * far.scale, far.distance);
        const near = (to: number, room: number): boolean => Math.abs(Math.atan2(Math.sin(yaw - to), Math.cos(yaw - to))) < room + half;
        if ((c.arc && near(c.arc.yaw, c.arc.half)) || (raised !== null && near(raised, 0.09))) {
          herd.hide(slot);
          continue;
        }
        shown.push(id);
        const y = far.y === undefined ? WATER_Y : far.y + Math.sin(this.time * 0.25 + id) * 2.5;
        herd.set(slot, from.x + Math.sin(yaw) * far.distance, y, from.z + Math.cos(yaw) * far.distance, yaw + Math.PI + far.turn, 0, 0, far.scale);
      }
      herd.commit();
    }
    this.shown = shown;
  }

  dispose(): void {
    for (const { herd, material } of this.herds.values()) {
      herd.dispose();
      herd.mesh.geometry.dispose();
      material.dispose();
    }
  }
}

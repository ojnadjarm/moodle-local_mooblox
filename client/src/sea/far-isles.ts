import { Frustum, Matrix4, MeshLambertMaterial, Sphere, Vector3, type Object3D } from 'three';
import { skyTint } from '../hub/rainbow-arch-art';
import { WATER_Y } from '../world/dressing';
import { centre, covers, HALF, HORIZON, sectorOf, settle, TALL, type Far, type Spot } from './far-isles-plan';
import { farGeometry, type FarKind } from './far-shapes';
import { Herd, type SeaContext, type SeaSystem } from './sea-life';

/** Metres over the water the feet melt into the far sea. */
const FEET = 3.5;

/** Depth (m) a sight goes down to make way for an arch, and the seconds it takes. */
const DOWN = 110;
const MAKE_WAY_S = 3;
/** Width (share of its distance) a thing is drawn before it comes into view: a quick look round finds it there. */
const EARLY = 0.25;

/** The arches that stand, and the harbour mouth of a place whose arches stand for good. */
export interface FarClear {
  readonly arches: readonly Spot[];
  readonly home: (Spot & { readonly yaw: number }) | null;
}

/** Haze per kind: ridges melt most. */
const hazeOf = (k: FarKind): number => (k === 'range' ? 0.74 : k === 'balloon' ? 0.25 : k === 'reader' ? 0.32 : 0.42);
/** How much more the sights of a sea with islands melt; ridges and balloons as ever. */
const PALER: Partial<Record<FarKind, number>> = { range: 0.06, balloon: 0.1 };
/**
 * The horizon: sights, ridges and balloons on rings round the boat (round the eye on foot), so they never come nearer; one
 * instanced mesh per kind, tinted by the sky behind, unfogged and depth-tested so anything real covers them. Scenery only: no
 * pick, no solid, no name. Only what the camera looks at is drawn. A sight behind an arch goes down into the sea until the arch is out of its way.
 */
export class FarIsles implements SeaSystem {
  private readonly herds = new Map<FarKind, { readonly herd: Herd; readonly ids: number[]; readonly material: MeshLambertMaterial }>();
  private readonly eye = new Vector3();
  private readonly view = new Frustum();
  private readonly lens = new Matrix4();
  private readonly ball = new Sphere();
  private placed: readonly (Far | null)[] | null = null;
  /** How far each thing is up (0-1). */
  private readonly up: number[] = [];
  private time = 0;
  /** The kind that is not in its place now, and whether mist hides them all. */
  away: FarKind | null = null;
  hidden = false;

  constructor(
    add: (o: Object3D) => void,
    private readonly clear: () => FarClear,
    /** A sea of islands has its sights paler than any island. */
    islands = false,
  ) {
    for (const kind of new Set(HORIZON.map((f) => f.kind))) {
      const material = new MeshLambertMaterial({ vertexColors: true, flatShading: true, fog: false });
      const haze = hazeOf(kind) + (islands ? (PALER[kind] ?? 0.34) : 0);
      material.onBeforeCompile = (shader) =>
        skyTint(shader, haze, kind === 'balloon' ? '' : `gl_FragColor.rgb = mix(gl_FragColor.rgb, linearToOutputTexel(vec4(pow(skyColour(normalize(toSpot)), vec3(2.2)), 1.0)).rgb, 1.0 - smoothstep(${WATER_Y.toFixed(1)}, ${(WATER_Y + FEET).toFixed(1)}, vSpot.y));`);
      material.customProgramCacheKey = () => `far-${kind}`;
      const ids = HORIZON.flatMap((f, id) => (f.kind === kind ? [id] : []));
      const herd = new Herd(farGeometry(kind), material, ids.length);
      herd.mesh.name = `far-${kind}`;
      herd.mesh.raycast = () => undefined;
      add(herd.mesh);
      this.herds.set(kind, { herd, ids, material });
    }
  }

  /** The meshes (probes). */
  get meshes() {
    return [...this.herds.values()].map((h) => h.herd.mesh);
  }

  /** What stands now, with half its width in m (probes). */
  get standing(): readonly (Far & { readonly half: number })[] {
    return (this.placed ?? []).flatMap((f, id) => (f !== null && this.up[id]! > 0 ? [{ ...f, half: HALF[f.kind] * f.scale }] : []));
  }

  /** The middle of the ring (probes). */
  centre: Spot = { x: 0, z: 0 };

  update(ctx: SeaContext, dt: number): void {
    this.time += dt;
    const { arches, home } = this.clear();
    const at = (this.centre = centre(home, ctx.afloat ? ctx.boat : ctx.camera.getWorldPosition(this.eye)));
    const first = this.placed === null;
    this.placed ??= home ? settle(HORIZON, arches, home) : HORIZON;
    const camera = ctx.camera;
    camera.updateMatrixWorld();
    this.view.setFromProjectionMatrix(this.lens.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const sectors = arches.map((a) => sectorOf(a, at));
    for (const { herd, ids } of this.herds.values()) {
      ids.forEach((id, slot) => {
        const far = this.placed![id];
        if (!far) return;
        const wanted = covers(far, sectors) || far.kind === this.away ? 0 : 1;
        const was = this.up[id] ?? 0;
        const up = (this.up[id] = first ? wanted : was + Math.max(-dt / MAKE_WAY_S, Math.min(dt / MAKE_WAY_S, wanted - was)));
        if (up === 0 || this.hidden) return herd.hide(slot);
        const sway = far.y !== undefined || far.kind === 'floating' ? Math.sin(this.time * 0.25 + id) * 2.5 : 0;
        const y = (far.y ?? WATER_Y) + sway - DOWN * (1 - up * up * (3 - 2 * up));
        const [x, z] = [at.x + Math.sin(far.yaw) * far.distance, at.z + Math.cos(far.yaw) * far.distance];
        this.ball.center.set(x, y, z);
        this.ball.radius = Math.max(HALF[far.kind], TALL) * far.scale + far.distance * EARLY;
        if (!this.view.intersectsSphere(this.ball)) return herd.hide(slot);
        herd.set(slot, x, y, z, far.yaw + Math.PI + far.turn, 0, 0, far.scale);
      });
      herd.commit();
    }
  }

  dispose(): void {
    for (const { herd, material } of this.herds.values()) {
      herd.dispose();
      herd.mesh.geometry.dispose();
      material.dispose();
    }
  }
}

import { Mesh, MeshLambertMaterial, type BufferGeometry, type Object3D } from 'three';
import { WATER_Y } from '../world/dressing';
import { GROUND_UNIFORMS, SNOW_RGB, UNLIT } from '../world/climate-look';
import { shadeIsles, type Haze } from '../world/haze';
import type { IsleShape } from './isle-shapes';
import { WALL, type Harbour } from './ports';
import type { SeaContext, SeaSystem } from './sea-life';

/** Seconds a shape takes to give way to its real island or to come, and the fog (0-1) at the island's near edge under which it gives way. */
const GIVE_WAY_S = 1.4;
const GIVE_WAY_FOG = 0.8;
/** Metres past which no island shows. */
const GONE = 400;
/** Metres past the clear water from which a shape stands larger than true, and how much (powers of its distance: all round, and its height once more). */
const TRUE = 110;
const LOOM = 0.75;
const RISE = 0.25;

/** One island: its shape and where it lies. */
export interface Isle {
  readonly shape: IsleShape;
  readonly port: Pick<Harbour, 'yaw'>;
  readonly x: number;
  readonly z: number;
}

/** What the sea tells of island `i`: its real one stands, its section is closed. */
export interface IsleState {
  real(i: number): boolean;
  shut(i: number): boolean;
}

type ShapeMesh = Mesh<BufferGeometry, MeshLambertMaterial>;
interface Slot {
  isle: Isle;
  mesh: ShapeMesh | null;
  /** Its real island stood on the last frame. */
  real: boolean;
  readonly gone: { value: number };
  readonly pale: { value: number };
}

/**
 * Every island beyond the haze as a shadow of itself: its own outline in light 3D, in its true place, in the tone the haze gives the
 * real one (`world/haze.ts`), so the real island comes out of its own shadow. Far off it stands a little larger than true; where the
 * real one takes over it is true to size. A closed section's is paler and has no surf.
 */
export class IsleShadows implements SeaSystem {
  private readonly slots: (Slot | null)[] = [];
  private jump = true;
  /** Mist hides them all. */
  hidden = false;

  constructor(
    private readonly add: (o: Object3D) => void,
    private readonly haze: Haze,
    private readonly view: number,
    private readonly state: IsleState,
    /** The shapes' geometries, made off the main thread. */
    private readonly make: (shapes: readonly IsleShape[]) => Promise<BufferGeometry[]>,
  ) {}

  /** Lays islands by index, new ones and ones that changed; each keeps the shape it has until its new one is made. */
  lay(isles: ReadonlyMap<number, Isle>): void {
    for (const [i, isle] of isles) {
      const slot = this.slots[i];
      if (slot) slot.isle = isle;
      else this.slots[i] = { isle, mesh: null, real: false, gone: { value: 1 }, pale: { value: this.state.shut(i) ? 1 : 0 } };
    }
    const all = [...isles];
    void this.make(all.map(([, isle]) => isle.shape)).then((made) => all.forEach(([i, isle], k) => {
      const slot = this.slots[i];
      if (slot?.isle !== isle) return made[k]!.dispose();
      if (slot.mesh) {
        slot.mesh.geometry.dispose();
        slot.mesh.geometry = made[k]!;
      } else this.add((slot.mesh = shapeMesh(made[k]!, slot)));
      slot.mesh.position.set(isle.x, WATER_Y, isle.z);
      slot.mesh.rotation.y = isle.port.yaw;
    })).catch((e: unknown) => console.error('mooblox: no island shapes', e));
  }

  /** Island `i` left the sea. */
  drop(i: number): void {
    free(this.slots[i]?.mesh);
    this.slots[i] = null;
  }

  /** The view jumps (a teleport): nothing fades on the next frame. */
  cut(): void {
    this.jump = true;
  }

  /** The shapes in the scene, by island (probes). */
  get meshes(): (ShapeMesh | null)[] {
    return this.slots.map((s) => s?.mesh ?? null);
  }

  /** Runs `draw` with every island within `reach` m of (x, z) there in its shape, true to size, the real ones too. */
  mirrored(x: number, z: number, reach: number, draw: () => void): void {
    const was = this.slots.map((s) => s?.mesh && { mesh: s.mesh, gone: s.gone, v: s.gone.value, on: s.mesh.visible, scale: s.mesh.scale.clone() });
    this.slots.forEach((s) => {
      if (!s?.mesh) return;
      s.mesh.visible = Math.hypot(s.isle.x - x, s.isle.z - z) - s.isle.shape.radius < reach;
      if (s.gone.value === 1) s.mesh.scale.setScalar(1);
      s.gone.value = 0;
      s.mesh.updateMatrixWorld();
    });
    draw();
    for (const w of was) {
      if (!w) continue;
      w.gone.value = w.v;
      w.mesh.visible = w.on;
      w.mesh.scale.copy(w.scale);
    }
  }

  /** The fog at the nearest edge of island `i` or its harbour. */
  fog(i: number): number | null {
    const slot = this.slots[i];
    if (!slot) return null;
    const { x, z, port, shape } = slot.isle;
    const u = shape.radius + WALL.u - 14;
    return Math.min(this.haze.fogAt(x, z, shape.radius), this.haze.fogAt(x + Math.sin(port.yaw) * u, z + Math.cos(port.yaw) * u, WALL.wide));
  }

  update(ctx: SeaContext, dt: number): void {
    const eye = ctx.camera.position;
    const step = this.jump ? 1 : dt / GIVE_WAY_S;
    const near: { x: number; z: number; r: number; pale: number; edge: number }[] = [];
    this.slots.forEach((slot, i) => {
      if (!slot) return;
      const { x, z, port, shape } = slot.isle;
      const edge = Math.hypot(x - eye.x, z - eye.z) - shape.radius;
      slot.pale.value = towards(slot.pale.value, this.state.shut(i) ? 1 : 0, step);
      near.push({ x: x + Math.sin(port.yaw) * 20, z: z + Math.cos(port.yaw) * 20, r: shape.radius + 34, pale: slot.pale.value, edge });
      if (!slot.mesh) return;
      const real = this.state.real(i);
      // A real island that is no longer drawn leaves no gap.
      slot.gone.value = slot.real && !real ? 0 : towards(slot.gone.value, real && this.fog(i)! < GIVE_WAY_FOG ? 1 : 0, step);
      slot.real = real;
      slot.mesh.visible = !this.hidden && slot.gone.value < 1 && edge < GONE;
      const k = Math.max(1, edge / (this.view + TRUE));
      slot.mesh.scale.set(k ** LOOM, k ** (LOOM + RISE), k ** LOOM);
    });
    this.jump = false;
    shadeIsles(near.sort((a, b) => a.edge - b.edge).slice(0, 3));
  }

  dispose(): void {
    for (const s of this.slots) free(s?.mesh);
    this.slots.length = 0;
    shadeIsles([]);
  }
}

const towards = (v: number, to: number, step: number): number => (v < to ? Math.min(to, v + step) : Math.max(to, v - step));

function free(mesh: ShapeMesh | null | undefined): void {
  mesh?.removeFromParent();
  mesh?.geometry.dispose();
  mesh?.material.dispose();
}

/** The mesh of a shape: hazed as an island in the haze is, its surf white, thinning as it gives way. */
function shapeMesh(geometry: BufferGeometry, { gone, pale }: Pick<Slot, 'gone' | 'pale'>): ShapeMesh {
  const material = new MeshLambertMaterial({ vertexColors: true, transparent: true });
  material.defines = { ISLE_SHAPE: '' };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uGone: gone, uShut: pale, uDay: { value: UNLIT }, uLie: GROUND_UNIFORMS.uLie });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float foam;\nvarying float vFoam;\nuniform vec2 uLie;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvFoam = foam;\nvColor.xyz = mix(vColor.xyz, ${SNOW_RGB}, 0.8 * uLie.x * smoothstep(0.3, 0.8, objectNormal.y));`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFoam;\nuniform float uGone;\nuniform vec3 uDay;').replace('#include <fog_fragment>', /* glsl */ `#include <fog_fragment>
      if (vFoam > 0.5) gl_FragColor.rgb = mix(linearToOutputTexel(vec4(vec3(0.93, 0.97, 1.0) * uDay, 1.0)).rgb, linearToOutputTexel(vec4(vHazeSky, 1.0)).rgb, 0.2 + 0.8 * smoothstep(280.0, 380.0, length(vHazeWorld.xz - hazeCentre.xz)));
      gl_FragColor.a = (1.0 - uGone) * (vFoam > 0.5 ? 1.0 - vIsle.y : 1.0);
      if (gl_FragColor.a < 0.004) discard;`);
  };
  material.customProgramCacheKey = () => 'isle-shadow';
  const mesh = new Mesh(geometry, material);
  mesh.name = 'isle-shadow';
  mesh.raycast = () => undefined;
  return mesh;
}

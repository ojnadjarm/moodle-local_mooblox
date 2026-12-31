import { Mesh, MeshLambertMaterial, type Object3D } from 'three';
import { WATER_Y } from '../world/dressing';
import { shadeIsles, type Haze } from '../world/haze';
import { isleShape, type IsleShape } from './isle-shapes';
import { WALL, type Harbour } from './ports';
import type { SeaContext, SeaSystem } from './sea-life';

/** Seconds a shape takes to give way to its real island, and the fog (0-1) at the island's near edge under which it does. */
const GIVE_WAY_S = 1.4;
const GIVE_WAY_FOG = 0.8;
/** Metres past which no island shows, and how much taller than true a far one stands (powers of its distance: all round, and its height once more). */
const GONE = 400;
const LOOM = 0.65;
const RISE = 0.35;

/** One island: its shape and where it lies. */
export interface Isle {
  readonly shape: IsleShape;
  readonly port: Harbour;
  readonly x: number;
  readonly z: number;
}

/**
 * Every island beyond the haze as a shadow of itself: its own outline in light 3D, in its true place, in the tone the haze gives the
 * real one (`world/haze.ts`), so the real island comes out of its own shadow. It stands a little larger than true far off and is true
 * to size where the real one takes over.
 */
export class IsleShadows implements SeaSystem {
  readonly meshes: Mesh<ReturnType<typeof isleShape>, MeshLambertMaterial>[];
  private readonly gone: { value: number }[];

  constructor(add: (o: Object3D) => void, private readonly isles: readonly Isle[], private readonly haze: Haze, private readonly view: number, private readonly real: (i: number) => boolean) {
    this.gone = isles.map(() => ({ value: 0 }));
    this.meshes = isles.map((isle, i) => {
      const material = new MeshLambertMaterial({ vertexColors: true });
      material.defines = { ISLE_SHAPE: '' };
      material.onBeforeCompile = (shader) => {
        shader.uniforms['uGone'] = this.gone[i]!;
        shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float foam;\nvarying float vFoam;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFoam = foam;');
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying float vFoam;\nuniform float uGone;')
          .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (uGone > 0.0 && fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))) < uGone) discard;')
          .replace('#include <fog_fragment>', '#include <fog_fragment>\nif (vFoam > 0.5) gl_FragColor.rgb = mix(linearToOutputTexel(vec4(vec3(0.93, 0.97, 1.0), 1.0)).rgb, linearToOutputTexel(vec4(vHazeSky, 1.0)).rgb, 0.2 + 0.8 * smoothstep(280.0, 380.0, length(vHazeWorld.xz - hazeCentre.xz)));');
      };
      material.customProgramCacheKey = () => 'isle-shadow';
      const mesh = new Mesh(isleShape(isle.shape), material);
      mesh.name = 'isle-shadow';
      mesh.position.set(isle.x, WATER_Y, isle.z);
      mesh.rotation.y = isle.port.yaw;
      mesh.raycast = () => undefined;
      add(mesh);
      return mesh;
    });
  }

  /** The fog at the nearest edge of island `i` or its harbour. */
  fog(i: number): number {
    const { x, z, port, shape } = this.isles[i]!;
    const u = shape.radius + WALL.u - 14;
    return Math.min(this.haze.fogAt(x, z, shape.radius), this.haze.fogAt(x + Math.sin(port.yaw) * u, z + Math.cos(port.yaw) * u, WALL.wide));
  }

  update(ctx: SeaContext, dt: number): void {
    const eye = ctx.camera.position;
    const near = this.isles.map(({ x, z, shape: { radius }, port }, i) => {
      const edge = Math.hypot(x - eye.x, z - eye.z) - radius;
      const real = this.real(i);
      const give = real && this.fog(i) < GIVE_WAY_FOG ? 1 : 0;
      const gone = this.gone[i]!;
      gone.value = Math.min(1, Math.max(0, gone.value + Math.sign(give - gone.value) * Math.min(Math.abs(give - gone.value), dt / GIVE_WAY_S)));
      const mesh = this.meshes[i]!;
      mesh.visible = gone.value < 1 && edge < GONE;
      const k = Math.max(1, edge / (this.view + 75));
      mesh.scale.set(k ** LOOM, k ** (LOOM + RISE), k ** LOOM);
      return { x: x + Math.sin(port.yaw) * 20, z: z + Math.cos(port.yaw) * 20, r: radius + 34, edge };
    });
    shadeIsles(near.sort((a, b) => a.edge - b.edge).slice(0, 3));
  }

  dispose(): void {
    for (const m of this.meshes) {
      m.removeFromParent();
      m.geometry.dispose();
      m.material.dispose();
    }
    shadeIsles([]);
  }
}

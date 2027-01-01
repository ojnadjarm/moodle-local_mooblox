import { ConeGeometry, InstancedMesh, Matrix4, MeshLambertMaterial, OctahedronGeometry, type BufferGeometry } from 'three';
import { paint } from './landmarks/shapes';
import { join, painted } from './loft';

/** A flock: birds, metres between two in the V (aside, behind), how high it flies, where it starts behind the child, metres a second, seconds it is there. */
const FLOCK = { birds: 11, aside: 2.1, behind: 1.9, high: 11.5, from: 34, aloft: 6, speed: 10, long: 19 } as const;

/** Geese in a V that come over the child from behind and fly to where the way goes on. One draw, their wings beaten by the GPU. */
export class Geese {
  readonly mesh: InstancedMesh;
  private readonly time = { value: 0 };
  private t = Infinity;
  private readonly at = { x: 0, y: 0, z: 0, yaw: 0 };

  constructor() {
    const material = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
    material.onBeforeCompile = (s) => {
      s.uniforms['uTime'] = this.time;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', `vec3 transformed = position;
float beat = uTime * 7.5 + instanceMatrix[3].x * 1.1 + instanceMatrix[3].z * 0.6, wing = max(0.0, abs(position.x) - 0.16);
transformed.y += wing * (0.12 + 0.62 * sin(beat - wing * 0.9)) - 0.05 * sin(beat);
transformed.x -= sign(position.x) * wing * 0.16 * abs(sin(beat));`);
    };
    material.customProgramCacheKey = () => 'geese';
    this.mesh = new InstancedMesh(goose(), material, FLOCK.birds);
    for (let i = 0; i < FLOCK.birds; i++) {
      // One side of the V is a bird longer, and none keeps its place to the inch.
      const [side, row] = [i % 2 ? 1 : -1, Math.ceil(i / 2) + (i > 8 && i % 2 === 0 ? 0.2 : 0)];
      const x = i === 10 ? 6 : row * side;
      this.mesh.setMatrixAt(i, new Matrix4().makeTranslation(x * FLOCK.aside + 0.3 * Math.sin(i * 5), 0.35 * Math.sin(i * 3.1), -Math.abs(x) * FLOCK.behind + 0.3 * Math.cos(i * 7)));
    }
    this.mesh.name = 'geese';
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    this.mesh.raycast = () => undefined;
  }

  get flying(): boolean {
    return this.t < FLOCK.long;
  }

  /** Where the first one flies. */
  get head(): { readonly x: number; readonly y: number; readonly z: number } {
    return this.mesh.position;
  }

  /** They come over (x, y, z) on their way to (tx, tz). */
  fly(x: number, y: number, z: number, tx: number, tz: number): void {
    const yaw = Math.atan2(tx - x, tz - z);
    Object.assign(this.at, { x: x - Math.sin(yaw) * FLOCK.from + Math.cos(yaw) * 3, y: y + FLOCK.high, z: z - Math.cos(yaw) * FLOCK.from - Math.sin(yaw) * 3, yaw });
    this.t = 0;
    this.time.value = 0;
  }

  step(dt: number): void {
    this.mesh.visible = this.flying;
    if (!this.flying) return;
    this.t += dt;
    this.time.value = this.t;
    const { x, y, z, yaw } = this.at;
    const d = this.t * FLOCK.speed;
    this.mesh.position.set(x + Math.sin(yaw) * d, y + (FLOCK.aloft * this.t) / FLOCK.long + 0.5 * Math.sin(this.t * 0.7), z + Math.cos(yaw) * d);
    this.mesh.rotation.set(0, yaw, 0.05 * Math.sin(this.t * 0.5));
    // The haze has nearly taken them by the time they go.
    this.mesh.scale.setScalar(Math.min(1, (FLOCK.long - this.t) / 2));
  }
}

/** A goose on the wing, facing +z, 2.9 m from tip to tip: seen from below and behind. */
function goose(): BufferGeometry {
  const parts = [
    paint(new OctahedronGeometry(1, 0).scale(0.24, 0.2, 0.72), 0x9a8468),
    paint(new OctahedronGeometry(1, 0).scale(0.19, 0.12, 0.42).translate(0, -0.1, -0.2), 0xf4efe4),
    paint(new ConeGeometry(0.1, 0.85, 4, 1, true).rotateX(Math.PI / 2).translate(0, 0.04, 0.88), 0x2f2c33),
    paint(new OctahedronGeometry(0.13, 0).scale(0.8, 0.85, 1.2).translate(0, 0.07, 1.24), 0x2f2c33),
    paint(new ConeGeometry(0.16, 0.34, 3, 1, true).rotateX(-Math.PI / 2).scale(1, 0.3, 1).translate(0, 0.02, -0.76), 0x2f2c33),
  ];
  const quad = (q: readonly (readonly number[])[], c: readonly number[]): BufferGeometry => {
    const v = [0, 1, 2, 0, 2, 3].map((i) => q[i]!);
    // Both faces of a wing are seen.
    const all = [...v, ...v.slice().reverse()];
    return painted(all.flat(), all.flatMap(() => c));
  };
  for (const s of [-1, 1]) {
    parts.push(quad([[s * 0.14, 0.06, 0.34], [s * 0.8, 0.06, 0.3], [s * 0.8, 0.06, -0.24], [s * 0.14, 0.06, -0.3]], [0.36, 0.27, 0.19]));
    parts.push(quad([[s * 0.8, 0.06, 0.3], [s * 1.45, 0.06, -0.02], [s * 1.4, 0.06, -0.22], [s * 0.8, 0.06, -0.24]], [0.09, 0.08, 0.09]));
  }
  return join(parts);
}

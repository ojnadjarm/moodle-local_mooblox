import { Color, InstancedMesh, MeshBasicMaterial, Object3D, OctahedronGeometry } from 'three';

/** A trail point: ground spot and height (m). */
export interface TrailPoint {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** Sparkles: how many, metres apart, how fast (m/s) they drift toward the mark, and how long (m) the trail reaches ahead. */
export const TRAIL = { count: 34, gap: 1.3, speed: 2.2, reach: 34 * 1.3 } as const;
/** Inside this far (m) from the camera a sparkle is gone, so none fills the view up close. */
const NEAR_EYE = 3;

/**
 * The spot `d` m along `route` (a polyline from the kid toward the mark), or null past its end. Pure.
 */
export function along(route: readonly TrailPoint[], d: number): TrailPoint | null {
  if (route.length === 0 || d < 0) return null;
  let left = d;
  for (let k = 1; k < route.length; k++) {
    const a = route[k - 1]!;
    const b = route[k]!;
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    if (left <= len) {
      const t = len > 0 ? left / len : 0;
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t };
    }
    left -= len;
  }
  return left === 0 ? route[route.length - 1]! : null;
}

/** The trail of teal and gold sparkles along the way to the student's mark, drifting toward it; none without one. */
export class MarkTrail {
  readonly mesh: InstancedMesh;
  private route: readonly TrailPoint[] = [];
  private phase = 0;
  private t = 0;
  private readonly dummy = new Object3D();

  constructor() {
    const mat = new MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0.92 });
    this.mesh = new InstancedMesh(new OctahedronGeometry(0.28, 0), mat, TRAIL.count);
    this.mesh.name = 'mark-trail';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    const teal = new Color(0x3fd6cc);
    const gold = new Color(0xffd65a);
    for (let k = 0; k < TRAIL.count; k++) this.mesh.setColorAt(k, k % 3 === 0 ? gold : teal);
    this.mesh.count = 0;
    this.mesh.visible = false;
  }

  /** The way to follow (from the kid toward the mark), or none. */
  set(route: readonly TrailPoint[] | null): void {
    this.route = route ?? [];
    this.mesh.visible = this.route.length > 1;
  }

  /** Whether it shows (probes). */
  get shown(): boolean {
    return this.mesh.visible && this.mesh.count > 0;
  }

  /** Drifts the sparkles along the way and twinkles them, fading those right by the camera at `eye`; call once per frame. */
  update(dt: number, eye: { readonly x: number; readonly y: number; readonly z: number }): void {
    if (!this.mesh.visible) return;
    this.t += dt;
    this.phase = (this.phase + dt * TRAIL.speed) % TRAIL.gap;
    let n = 0;
    for (let k = 0; k < TRAIL.count; k++) {
      const d = 1.2 + k * TRAIL.gap + this.phase;
      const p = along(this.route, d);
      if (!p) break;
      // Fades in near the kid and out at the far end of the reach.
      const fade = Math.min(1, (d - 1.2) / 2.5, (TRAIL.reach - d) / 6, (Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z) - NEAR_EYE) / 3);
      const s = Math.max(0.05, fade) * (0.75 + 0.35 * Math.sin(this.t * 7 + k * 1.7));
      this.dummy.position.set(p.x, p.y + 0.45 + 0.12 * Math.sin(this.t * 3 + k), p.z);
      this.dummy.rotation.set(0, this.t * 2 + k, 0);
      this.dummy.scale.setScalar(s);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(n++, this.dummy.matrix);
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as MeshBasicMaterial).dispose();
    this.mesh.dispose();
  }
}

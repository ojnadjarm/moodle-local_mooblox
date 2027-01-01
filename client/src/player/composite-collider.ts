import { Box3, Ray, Vector3 } from 'three';
import type { Collider, RayHit } from './collider';

/** One static collider and the world box it covers. */
export interface ColliderPart {
  readonly collider: Collider;
  readonly bounds: Box3;
  /** True while the camera may pass through it: walls that open to show who is behind them. */
  readonly open?: () => boolean;
}

/** Static world collision made of parts that come and go (streamed districts): each part the capsule touches pushes in turn. */
export class CompositeCollider implements Collider {
  private parts: readonly ColliderPart[] = [];
  /** Parts outside streaming (the trophy hall, the monument); `set` keeps them. */
  private statics: ColliderPart[] = [];
  private readonly a = new Vector3();
  private readonly b = new Vector3();
  private readonly box = new Box3();
  private readonly push = new Vector3();
  private readonly ray = new Ray();
  private readonly far = new Vector3();

  /** Replaces the parts (after a district was built or freed). */
  set(parts: readonly ColliderPart[]): void {
    this.parts = parts;
  }

  /** Adds a part that stays until its remover runs. */
  addStatic(part: ColliderPart): () => void {
    this.statics = [...this.statics, part];
    return () => {
      this.statics = this.statics.filter((p) => p !== part);
    };
  }

  cast(origin: Vector3, dir: Vector3, far: number): RayHit | null {
    return this.hit(origin, dir, far, false);
  }

  private hit(origin: Vector3, dir: Vector3, far: number, eye: boolean): RayHit | null {
    const ray = this.ray.set(origin, dir);
    let best: RayHit | null = null;
    for (const parts of [this.parts, this.statics]) {
      for (const part of parts) {
        if (eye && part.open?.()) continue;
        const hit = part.bounds.containsPoint(origin) || ray.intersectBox(part.bounds, this.far) ? part.collider.cast?.(origin, dir, far) : null;
        if (hit && (!best || hit.distance < best.distance)) best = hit;
      }
    }
    return best;
  }

  /** The same world for the camera: without what is open to it now. */
  readonly eye: Collider = {
    resolve: (start, end, radius) => this.pushed(start, end, radius, true),
    cast: (origin, dir, far) => this.hit(origin, dir, far, true),
  };

  resolve(start: Vector3, end: Vector3, radius: number): Vector3 {
    return this.pushed(start, end, radius, false);
  }

  private pushed(start: Vector3, end: Vector3, radius: number, eye: boolean): Vector3 {
    const a = this.a.copy(start);
    const b = this.b.copy(end);
    const box = this.box.makeEmpty().expandByPoint(a).expandByPoint(b);
    box.min.x -= radius + 1;
    box.min.y -= radius + 1;
    box.min.z -= radius + 1;
    box.max.x += radius + 1;
    box.max.y += radius + 1;
    box.max.z += radius + 1;
    for (const parts of [this.parts, this.statics]) {
      for (let i = 0; i < parts.length; i++) {
        const part = parts[i]!;
        if (!part.bounds.intersectsBox(box) || (eye && part.open?.())) continue;
        const p = part.collider.resolve(a, b, radius);
        a.add(p);
        b.add(p);
      }
    }
    return this.push.subVectors(a, start);
  }
}

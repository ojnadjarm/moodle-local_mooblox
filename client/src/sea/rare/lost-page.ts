import { DoubleSide, MathUtils, Mesh, MeshLambertMaterial } from 'three';
import { smooth } from '../../world/climate';
import type { SeaContext, SeaEnv, SeaSystem } from '../sea-life';
import { pageShape } from './reader-shapes';

type Point = { readonly x: number; readonly y: number; readonly z: number };
/** Seconds it is in the air, metres before the child it comes down, and metres from it the child takes it. */
const FALL = 11;
const BEFORE = 3.2;
const REACH = 1.5;
/** How far beside the child's view of the giant (rad): the child does not stand before it. */
const ASIDE = 0.55;

/** A page out of the Reader's book: it sails down to the beach before the child and lies there until they take it. */
export class LostPage implements SeaSystem {
  readonly mesh = new Mesh(pageShape(), new MeshLambertMaterial({ vertexColors: true, flatShading: true, side: DoubleSide }));
  private from: Point | null = null;
  private to: Point = { x: 0, y: 0, z: 0 };
  private t = 0;
  private fell = false;

  /** `ground`: how high the ground is at a place, null over the water. */
  constructor(private readonly env: SeaEnv, private readonly kid: Point, private readonly ground: (x: number, z: number) => number | null) {
    this.mesh.name = 'lost-page';
    this.mesh.visible = false;
    env.add(this.mesh);
  }

  /** It slips out of the book at `from` and comes down before the child, once a visit. */
  fall(from: Point, kid: Point | null): void {
    if (this.fell || !kid) return;
    this.fell = true;
    const yaw = Math.atan2(from.x - kid.x, from.z - kid.z);
    for (let m = BEFORE; m >= 0; m -= 0.2) {
      const a = yaw + (Math.round(m * 5) % 2 ? ASIDE : -ASIDE);
      const [x, z] = [kid.x + Math.sin(a) * m, kid.z + Math.cos(a) * m];
      const y = this.ground(x, z);
      if (y === null || Math.abs(y - kid.y) > 1.2) continue;
      this.to = { x, y, z };
      this.from = from;
      this.t = 0;
      this.mesh.visible = true;
      return;
    }
  }

  update(ctx: SeaContext, dt: number): void {
    if (!this.from) return;
    this.t += dt;
    const k = Math.min(1, this.t / FALL);
    const { from, to } = this;
    const m = smooth(k);
    // It swings from side to side like a leaf, less and less.
    const sway = (1 - k) * Math.sin(this.t * 2.1);
    const d = Math.hypot(from.x - to.x, from.z - to.z);
    this.mesh.position.set(
      MathUtils.lerp(from.x, to.x, m) + ((from.z - to.z) / d) * sway * 5,
      to.y + 0.06 + (from.y - to.y) * (1 - m) ** 1.6 + Math.abs(sway) * 1.2,
      MathUtils.lerp(from.z, to.z, m) - ((from.x - to.x) / d) * sway * 5,
    );
    this.mesh.rotation.set(0.5 * (1 - k) * Math.cos(this.t * 2.1), Math.atan2(from.x - to.x, from.z - to.z) + this.t * 0.6 * (1 - k), sway * 0.9);
    this.mesh.scale.setScalar(1 + 2.5 * (1 - m));
    const near = Math.hypot(to.x - this.kid.x, to.z - this.kid.z);
    if (k < 1 || ctx.afloat || near > REACH || Math.abs(to.y - this.kid.y) > 1.5) return;
    this.from = null;
    this.mesh.visible = false;
    this.env.sparkle(to.x, to.y + 0.6, to.z);
    this.env.play('prompt');
    this.env.events.emit({ kind: 'pickup', what: 'page', x: to.x, z: to.z, payload: {} });
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as MeshLambertMaterial).dispose();
  }
}

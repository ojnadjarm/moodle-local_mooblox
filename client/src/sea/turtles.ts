import { WATER_Y } from '../world/dressing';
import { turtleGeometry } from './creatures';
import { Herd, tierCount, type SeaContext, type SeaEnv, type SeaSystem, type TierCount } from './sea-life';

const COUNT: TierCount = [0, 2, 3, 4];
/** Turtles paddle a ring this far past the nearest island's rim (m), and show while the boat is within `NEAR` of that rim. */
const RING = 13;
const NEAR = 90;

/** Sea turtles paddling round the shore of the island nearest the boat, lifting their heads to breathe. */
export class Turtles implements SeaSystem {
  private readonly herd: Herd;
  private readonly n: number;
  private island = -1;
  private readonly met = new Set<number>();

  constructor(private readonly env: SeaEnv) {
    this.n = tierCount(COUNT, env.tier);
    this.herd = new Herd(turtleGeometry(), env.kit.sceneryInstanced, this.n);
    env.add(this.herd.mesh);
  }

  update(ctx: SeaContext): void {
    if (!this.n) return;
    const b = ctx.boat;
    let best = Infinity;
    let near = -1;
    for (const i of ctx.islands) {
      const d = Math.hypot(i.x - b.x, i.z - b.z) - i.radius;
      if (d < best) {
        best = d;
        near = i.index;
      }
    }
    if (best > NEAR) near = -1;
    if (near !== this.island) {
      this.island = near;
      if (near >= 0 && !this.met.has(near)) {
        this.met.add(near);
        this.env.events.emit({ kind: 'spot', what: 'Sea turtle', x: b.x, z: b.z });
      }
    }
    const isle = near >= 0 ? ctx.islands[near]! : null;
    for (let k = 0; k < this.n; k++) {
      if (!isle) {
        this.herd.hide(k);
        continue;
      }
      const dir = k % 2 ? 1 : -1;
      const a = dir * ctx.time * 0.04 + (k / this.n) * Math.PI * 2;
      const r = isle.radius + RING + (k % 3) * 3;
      const x = isle.x + Math.cos(a) * r;
      const z = isle.z + Math.sin(a) * r;
      const breathe = Math.max(0, Math.sin(ctx.time * 0.5 + k * 2));
      this.herd.set(k, x, WATER_Y - 0.32 + breathe * 0.12, z, Math.atan2(-Math.sin(a) * dir, Math.cos(a) * dir), -breathe * 0.2, Math.sin(ctx.time * 1.5 + k) * 0.08);
    }
    this.herd.commit();
  }

  dispose(): void {
    this.herd.dispose();
    this.herd.mesh.geometry.dispose();
  }
}
